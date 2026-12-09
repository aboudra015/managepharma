// Caisse : chercher, ajouter, encaisser. Trois gestes pour une vente simple.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, fcfa, num, modal, toast, options, dateFr, heure, imprimer, formData } from '../ui.js';
import { ICONES } from '../icones.js';

// Panier en cours : gardé si l'on change d'écran.
const brouillon = { lignes: [], clientId: '', tiersId: '', numAssure: '', surOrdonnance: false, prescripteur: '', patient: '', age: '' };

export function ticketHtml(v) {
  const p = db.params();
  return `<div class="ticket" id="ticket">
    <strong>${esc(p.nom || 'Pharmacie')}</strong><small>${esc(p.adresse || '')}${p.telephone ? ' · ' + esc(p.telephone) : ''}</small>
    <hr><div class="t-row"><span>Vente n° ${esc(db.numDoc(v))}</span><span>${dateFr(v.date)} ${heure(v.date)}</span></div>
    <small>Servi par ${esc(v.vendeur || '')}${v.ordonnanceNumero ? ` · Ordonnancier n° ${esc(v.ordonnanceNumero)}` : ''}</small><hr>
    ${v.lignes.map((l) => `<div class="t-line"><span>${esc(l.nom)}</span><span>${num(l.qte)} × ${num(l.pu)}</span><span>${num(l.total)}</span>
      <small>Lot ${esc(l.lots.map((a) => a.numero).join(', '))}</small></div>`).join('')}
    <hr><div class="t-row"><span>Total</span><strong>${fcfa(v.total)}</strong></div>
    ${v.partTiers ? `<div class="t-row"><span>Pris en charge ${esc(v.tiersNom)}</span><span>− ${fcfa(v.partTiers)}</span></div>
      <div class="t-row"><span>Assuré n°</span><span>${esc(v.numAssure)}</span></div>` : ''}
    <div class="t-row"><span>Payé par le patient</span><strong>${fcfa(v.partPatient)}</strong></div>
    ${v.paiements.map((x) => `<div class="t-row"><span>${esc(m.MODES[x.mode])}${x.ref ? ' · ' + esc(x.ref) : ''}</span><span>${fcfa(x.montant)}</span></div>`).join('')}
    ${v.rendu ? `<div class="t-row"><span>Monnaie rendue</span><span>${fcfa(v.rendu)}</span></div>` : ''}
    <hr><small>Merci de votre visite. Bonne santé !</small></div>`;
}

export function montrerTicket(v) {
  modal(`Ticket n° ${db.numDoc(v)}`, `${ticketHtml(v)}<div class="actions"><button class="btn ghost" data-close>Fermer</button>
    <button class="btn" id="print">${ICONES.imprimer} Imprimer</button></div>`, { onOpen: (b) => { $('#print', b).onclick = imprimer; } });
}

export default function caisse(el) {
  const u = m.utilisateur();
  const tiersList = db.all('tiers');
  const clients = db.all('clients').sort((a, b) => a.nom.localeCompare(b.nom));

  el.innerHTML = `
  <header class="page-head"><h1>Caisse</h1><p class="muted">Lecteur de code-barres, nom commercial ou DCI : tapez, puis Entrée.</p></header>
  <div class="pos">
    <section class="pos-left">
      <label class="search">${ICONES.recherche}<input id="q" type="search" placeholder="Rechercher un produit…" autocomplete="off" aria-label="Rechercher un produit"></label>
      <div id="res" class="tiles"></div>
    </section>
    <section class="pos-right card">
      <div class="who">
        <label>Client<select id="client">${options(clients.map((c) => [c.id, c.nom]), brouillon.clientId, { empty: 'Patient de passage' })}</select></label>
        <label>Tiers payant<select id="tiers">${options(tiersList.map((t) => [t.id, `${t.nom} (${t.taux} %)`]), brouillon.tiersId, { empty: 'Aucun' })}</select></label>
        <label id="assure-l">N° d'assuré<input id="assure" value="${esc(brouillon.numAssure)}"></label>
      </div>
      <div id="cart" class="cart"></div>
      <fieldset id="ordo" class="ordo">
        <label class="check"><input type="checkbox" id="surOrdo" ${brouillon.surOrdonnance ? 'checked' : ''}> Délivrance sur ordonnance</label>
        <div class="ordo-f">
          <label>Prescripteur<input id="prescripteur" value="${esc(brouillon.prescripteur)}" placeholder="Dr …, structure"></label>
          <label>Patient<input id="patient" value="${esc(brouillon.patient)}"></label>
          <label>Âge<input id="age" value="${esc(brouillon.age)}" inputmode="numeric"></label>
        </div>
      </fieldset>
      <div id="totaux" class="totaux"></div>
      <div class="actions"><button class="btn ghost" id="vider">Vider</button><button class="btn big" id="payer">Encaisser</button></div>
    </section>
  </div>`;

  const q = $('#q', el);
  const tiers = () => db.get('tiers', brouillon.tiersId);

  function chercher() {
    const s = q.value.trim().toLowerCase();
    const list = db.find('produits', (p) => p.actif && (!s || p.nom.toLowerCase().includes(s) || (p.dci || '').toLowerCase().includes(s) || p.codeBarre === s))
      .sort((a, b) => a.nom.localeCompare(b.nom)).slice(0, s ? 30 : 12);
    $('#res', el).innerHTML = list.map((p) => {
      const st = m.stockVendable(p.id);
      return `<button class="tile ${st ? '' : 'off'}" data-id="${esc(p.id)}" ${st ? '' : 'disabled'}>
        <strong>${esc(p.nom)}</strong><small>${esc(p.dci || m.CATEGORIES[p.categorie])}</small>
        <span class="t-foot"><b>${fcfa(p.prixVente)}</b><span class="${st <= (p.seuilMin || 0) ? 'low' : ''}">${st ? num(st) + ' en stock' : 'Rupture'}</span></span>
        ${m.estClasse(p) ? `<span class="pill rouge">${esc(m.CLASSES[p.classe])}</span>` : ''}</button>`;
    }).join('') || '<div class="empty">Aucun produit trouvé.</div>';
  }

  function ajouter(id, qte = 1) {
    const p = db.get('produits', id);
    const l = brouillon.lignes.find((x) => x.produitId === id);
    const voulu = (l?.qte || 0) + qte;
    if (voulu > m.stockVendable(id)) return toast(`Stock insuffisant : ${m.stockVendable(id)} disponibles`, 'warn');
    if (l) l.qte = voulu; else brouillon.lignes.push({ produitId: id, qte, pu: p.prixVente });
    if (m.estClasse(p)) brouillon.surOrdonnance = true;
    panier();
  }

  // Générique moins cher avec la même DCI et du stock : on le propose.
  function alternative(p) {
    if (!p.dci) return null;
    return db.find('produits', (x) => x.actif && x.id !== p.id && x.dci === p.dci && x.prixVente < p.prixVente && m.stockVendable(x.id) > 0)
      .sort((a, b) => a.prixVente - b.prixVente)[0] || null;
  }

  function panier() {
    const t = tiers();
    const cart = $('#cart', el);
    if (!brouillon.lignes.length) cart.innerHTML = '<div class="empty">Le panier est vide. Touchez un produit pour l\'ajouter.</div>';
    else cart.innerHTML = brouillon.lignes.map((l, i) => {
      const p = db.get('produits', l.produitId);
      const alt = alternative(p);
      const part = m.partTiers(t, p, l.pu * l.qte);
      return `<div class="line">
        <div class="l-name"><strong>${esc(p.nom)}</strong>
          <small>${fcfa(l.pu)} l'unité${part ? ` · ${esc(t.nom.split(' ')[0])} prend ${fcfa(part)}` : t ? ' · non couvert' : ''}</small>
          ${alt ? `<button class="link" data-sub="${i}" data-alt="${esc(alt.id)}">Proposer ${esc(alt.nom)} à ${fcfa(alt.prixVente)}</button>` : ''}</div>
        <div class="qty"><button class="icon-btn" data-moins="${i}" aria-label="Moins">${ICONES.moins}</button>
          <input type="number" min="1" value="${l.qte}" data-q="${i}" aria-label="Quantité">
          <button class="icon-btn" data-plus="${i}" aria-label="Plus">${ICONES.plus}</button></div>
        <strong class="l-tot">${fcfa(l.pu * l.qte)}</strong>
        <button class="icon-btn" data-del="${i}" aria-label="Retirer">${ICONES.poubelle}</button></div>`;
    }).join('');
    const total = brouillon.lignes.reduce((s, l) => s + l.pu * l.qte, 0);
    const part = brouillon.lignes.reduce((s, l) => s + m.partTiers(t, db.get('produits', l.produitId), l.pu * l.qte), 0);
    $('#totaux', el).innerHTML = `<div><span>Total</span><span>${fcfa(total)}</span></div>
      ${t ? `<div><span>Part ${esc(t.nom)}</span><span>− ${fcfa(part)}</span></div>` : ''}
      <div class="due"><span>À payer</span><strong>${fcfa(total - part)}</strong></div>`;
    const classe = brouillon.lignes.some((l) => m.estClasse(db.get('produits', l.produitId)));
    $('#ordo', el).classList.toggle('need', classe);
    $('#surOrdo', el).checked = brouillon.surOrdonnance || classe;
    $('#surOrdo', el).disabled = classe;
    $('#ordo', el).classList.toggle('open', brouillon.surOrdonnance || classe);
    $('#assure-l', el).hidden = !t;
    $('#payer', el).disabled = !brouillon.lignes.length;
  }

  q.addEventListener('input', chercher);
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const s = q.value.trim();
    const exact = db.find('produits', (p) => p.codeBarre && p.codeBarre === s)[0];
    const first = exact || db.find('produits', (p) => p.actif && m.stockVendable(p.id) > 0 && (p.nom.toLowerCase().includes(s.toLowerCase()) || (p.dci || '').toLowerCase().includes(s.toLowerCase())))[0];
    if (first) { ajouter(first.id); q.value = ''; chercher(); }
  });
  $('#res', el).onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) ajouter(b.dataset.id); };
  $('#cart', el).onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.plus) ajouter(brouillon.lignes[d.plus].produitId);
    if (d.moins) { const l = brouillon.lignes[d.moins]; if (l.qte > 1) l.qte--; else brouillon.lignes.splice(d.moins, 1); panier(); }
    if (d.del) { brouillon.lignes.splice(d.del, 1); panier(); }
    if (d.sub) { const l = brouillon.lignes[d.sub]; const alt = db.get('produits', d.alt); l.produitId = alt.id; l.pu = alt.prixVente; l.qte = Math.min(l.qte, m.stockVendable(alt.id)); toast('Générique substitué'); panier(); }
  };
  $('#cart', el).onchange = (e) => {
    const i = e.target.dataset.q; if (i === undefined) return;
    const l = brouillon.lignes[i]; const max = m.stockVendable(l.produitId);
    l.qte = Math.max(1, Math.min(max, Number(e.target.value) || 1));
    if (Number(e.target.value) > max) toast(`Stock limité à ${max}`, 'warn');
    panier();
  };
  $('#client', el).onchange = (e) => {
    brouillon.clientId = e.target.value;
    const c = db.get('clients', brouillon.clientId);
    brouillon.tiersId = c?.tiersId || ''; brouillon.numAssure = c?.numAssure || '';
    $('#tiers', el).value = brouillon.tiersId; $('#assure', el).value = brouillon.numAssure;
    if (c && !brouillon.patient) { brouillon.patient = c.nom; $('#patient', el).value = c.nom; }
    panier();
  };
  $('#tiers', el).onchange = (e) => { brouillon.tiersId = e.target.value; panier(); };
  for (const k of ['assure', 'prescripteur', 'patient', 'age']) $('#' + k, el).oninput = (e) => { brouillon[k === 'assure' ? 'numAssure' : k] = e.target.value; };
  $('#surOrdo', el).onchange = (e) => { brouillon.surOrdonnance = e.target.checked; panier(); };
  $('#vider', el).onclick = () => { Object.assign(brouillon, { lignes: [], clientId: '', tiersId: '', numAssure: '', surOrdonnance: false, prescripteur: '', patient: '', age: '' }); caisse(el); };
  $('#payer', el).onclick = () => encaisser(el, u);

  chercher(); panier(); q.focus();
}

function encaisser(el, u) {
  const t = db.get('tiers', brouillon.tiersId);
  const client = db.get('clients', brouillon.clientId);
  const classe = brouillon.lignes.some((l) => m.estClasse(db.get('produits', l.produitId)));
  const ordo = brouillon.surOrdonnance || classe;
  if (ordo && (!brouillon.prescripteur || !brouillon.patient)) return toast('Renseignez le prescripteur et le patient de l\'ordonnance', 'warn');
  if (t && !brouillon.numAssure) return toast('Renseignez le numéro d\'assuré', 'warn');
  const total = brouillon.lignes.reduce((s, l) => s + l.pu * l.qte, 0);
  const part = brouillon.lignes.reduce((s, l) => s + m.partTiers(t, db.get('produits', l.produitId), l.pu * l.qte), 0);
  const du = total - part;
  const pharmaciens = db.find('users', (x) => x.actif && m.peutDelivrerClasses(x));
  const besoinVisa = classe && !m.peutDelivrerClasses(u);
  const dispoCredit = client ? Math.max(0, (client.plafondCredit || 0) - (client.solde || 0)) : 0;

  const { close } = modal('Encaissement', `<form id="pay" class="pay" novalidate>
    <p class="due-big">${fcfa(du)}<small>à payer par le patient</small></p>
    <div class="modes">${Object.entries(m.MODES).map(([k, lbl]) => `<button type="button" class="mode" data-tout="${k}" ${k === 'credit' && !dispoCredit ? 'disabled' : ''}>Tout en ${esc(lbl)}</button>`).join('')}</div>
    <div class="pay-grid">
      <label>Espèces<input type="number" name="especes" min="0" step="1" value="${du}"></label>
      <label>Montant remis par le client<input type="number" name="recu" min="0" step="1" placeholder="${du}"></label>
      <label>Orange Money<input type="number" name="orange" min="0" step="1" value="0"></label>
      <label>Réf. transaction Orange<input name="orangeRef" placeholder="ex. MP2412…"></label>
      <label>Moov Money<input type="number" name="moov" min="0" step="1" value="0"></label>
      <label>Réf. transaction Moov<input name="moovRef"></label>
      <label>Crédit client<input type="number" name="credit" min="0" step="1" value="0" ${dispoCredit ? '' : 'disabled'}></label>
      <p class="muted">${client ? `Crédit disponible : ${fcfa(dispoCredit)}` : 'Crédit : choisissez d\'abord un client'}</p>
    </div>
    ${besoinVisa ? `<fieldset class="visa"><legend>Produit classé : visa d'un pharmacien</legend>
      <label>Pharmacien<select name="visaUser">${options(pharmaciens.map((x) => [x.id, x.nom]))}</select></label>
      <label>Code PIN<input type="password" name="visaPin" inputmode="numeric" required></label></fieldset>` : ''}
    <p id="pay-msg" class="pay-msg"></p>
    <div class="actions"><button type="button" class="btn ghost" data-close>Retour</button><button class="btn big">Valider la vente</button></div></form>`, { wide: true });

  const f = $('#pay');
  const maj = () => {
    const d = formData(f);
    const somme = (d.especes || 0) + (d.orange || 0) + (d.moov || 0) + (d.credit || 0);
    const rendu = d.recu ? d.recu - (d.especes || 0) : 0;
    const msg = $('#pay-msg');
    if (somme !== du) { msg.className = 'pay-msg warn'; msg.textContent = somme < du ? `Il manque ${fcfa(du - somme)}` : `${fcfa(somme - du)} de trop`; }
    else if (rendu < 0) { msg.className = 'pay-msg warn'; msg.textContent = `Montant remis insuffisant de ${fcfa(-rendu)}`; }
    else { msg.className = 'pay-msg ok'; msg.textContent = rendu > 0 ? `Monnaie à rendre : ${fcfa(rendu)}` : 'Le compte est bon.'; }
    return { d, somme, rendu };
  };
  f.oninput = maj;
  $$('[data-tout]', f).forEach((b) => b.onclick = () => {
    for (const k of Object.keys(m.MODES)) f.elements[k].value = 0;
    f.elements[b.dataset.tout].value = b.dataset.tout === 'credit' ? Math.min(du, dispoCredit) : du;
    maj();
  });
  maj();
  f.onsubmit = (e) => {
    e.preventDefault();
    const { d, somme, rendu } = maj();
    if (somme !== du || rendu < 0) return toast('Le montant encaissé ne correspond pas', 'warn');
    if ((d.credit || 0) > dispoCredit) return toast('Plafond de crédit dépassé', 'warn');
    if (((d.orange && !d.orangeRef) || (d.moov && !d.moovRef))) return toast('Saisissez la référence de la transaction mobile', 'warn');
    if (besoinVisa) {
      const ph = db.get('users', d.visaUser);
      if (!ph || String(ph.pin) !== String(d.visaPin)) return toast('Visa du pharmacien refusé', 'err');
    }
    const paiements = [['especes', ''], ['orange', d.orangeRef], ['moov', d.moovRef], ['credit', '']]
      .filter(([k]) => d[k] > 0).map(([k, ref]) => ({ mode: k, montant: d[k], ref }));
    try {
      const v = m.enregistrerVente({ panier: brouillon.lignes, client, tiers: t, numAssure: brouillon.numAssure, paiements,
        ordonnance: ordo ? { prescripteur: brouillon.prescripteur, patient: brouillon.patient, age: brouillon.age, visa: besoinVisa ? db.get('users', d.visaUser).nom : u.nom } : null });
      if (rendu > 0) { v.rendu = rendu; db.put('ventes', v); }
      m.audit('vente', `n° ${db.numDoc(v)} · ${v.total} FCFA`);
      close();
      Object.assign(brouillon, { lignes: [], clientId: '', tiersId: '', numAssure: '', surOrdonnance: false, prescripteur: '', patient: '', age: '' });
      toast(`Vente n° ${db.numDoc(v)} enregistrée`);
      caisse(el);
      montrerTicket(v);
    } catch (err) { toast(err.message, 'err'); }
  };
}

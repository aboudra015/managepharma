// Fournisseurs et commandes : proposition automatique, envoi, réception par lot.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, fcfa, num, modal, toast, options, formData, dateFr, today, pill, copier } from '../ui.js';
import { ICONES } from '../icones.js';

const STATUTS = { brouillon: ['Brouillon', 'gris'], envoyee: ['Envoyée', 'orange'], recue: ['Reçue', 'vert'] };

export default function commandes(el) {
  const cmds = db.all('commandes').sort((a, b) => b.date.localeCompare(a.date));
  const fournisseurs = db.all('fournisseurs');
  const aCommander = db.find('produits', (p) => p.actif && m.besoinCommande(p) > 0);
  el.innerHTML = `
  <header class="page-head"><div><h1>Commandes</h1><p class="muted">${aCommander.length} produits sont sous leur seuil minimum.</p></div>
    <button class="btn" id="proposer">${ICONES.plus} Proposer une commande</button></header>
  <section class="card scroll"><h2>Commandes</h2>
    <table class="table stack"><thead><tr><th class="r">N°</th><th>Date</th><th>Fournisseur</th><th class="r">Lignes</th><th class="r">Montant</th><th>Statut</th><th></th></tr></thead><tbody>
    ${cmds.map((c) => `<tr><td class="r">${esc(db.numDoc(c))}</td><td>${dateFr(c.date)}</td><td>${esc(c.fournisseur)}</td><td class="r">${c.lignes.length}</td>
      <td class="r nowrap">${fcfa(c.lignes.reduce((s, l) => s + l.qte * (l.prixAchat || 0), 0))}</td><td>${pill(...STATUTS[c.statut])}</td>
      <td class="r nowrap">${c.statut !== 'recue' ? `<button class="link" data-voir="${esc(c.id)}">Ouvrir</button> <button class="link" data-recevoir="${esc(c.id)}">Réceptionner</button>` : `<button class="link" data-voir="${esc(c.id)}">Voir</button>`}</td></tr>`).join('')
      || '<tr><td colspan="7"><div class="empty">Aucune commande pour l\'instant.</div></td></tr>'}</tbody></table></section>
  <section class="card"><div class="row-head"><h2>Fournisseurs</h2><button class="btn ghost" id="fourn">${ICONES.plus} Ajouter</button></div>
    <ul class="cards">${fournisseurs.map((f) => `<li><strong>${esc(f.nom)}</strong><small>${esc(f.type || '')}${f.telephone ? ' · ' + esc(f.telephone) : ''} · livraison en ${esc(f.delai ?? '?')} j</small>
      <button class="link" data-f="${esc(f.id)}">Modifier</button></li>`).join('')}</ul></section>`;

  const refresh = () => commandes(el);
  $('#proposer', el).onclick = () => {
    if (!fournisseurs.length) return toast('Ajoutez d\'abord un fournisseur', 'warn');
    const c = db.put('commandes', { numero: db.nextNumber('commandes'), poste: db.poste(), fournisseurId: fournisseurs[0].id, fournisseur: fournisseurs[0].nom, date: new Date().toISOString(), statut: 'brouillon',
      lignes: aCommander.map((p) => ({ produitId: p.id, nom: p.nom, qte: m.besoinCommande(p), prixAchat: p.prixAchat })) });
    m.audit('commande créée', `n° ${db.numDoc(c)}`);
    ouvrir(c.id, refresh);
  };
  $('#fourn', el).onclick = () => fournisseur(null, refresh);
  $$('[data-f]', el).forEach((b) => b.onclick = () => fournisseur(b.dataset.f, refresh));
  $$('[data-voir]', el).forEach((b) => b.onclick = () => ouvrir(b.dataset.voir, refresh));
  $$('[data-recevoir]', el).forEach((b) => b.onclick = () => recevoir(b.dataset.recevoir, refresh));
}

function texteCommande(c) {
  const p = db.params();
  return `Bon de commande n° ${db.numDoc(c)} – ${p.nom || ''}\nDate : ${dateFr(c.date)}\nFournisseur : ${c.fournisseur}\n\n`
    + c.lignes.map((l) => `- ${l.nom} : ${l.qte}`).join('\n') + `\n\nMerci de confirmer la disponibilité.`;
}

function ouvrir(id, refresh) {
  const c = db.get('commandes', id);
  const modifiable = c.statut === 'brouillon';
  const produits = db.find('produits', (p) => p.actif).sort((a, b) => a.nom.localeCompare(b.nom));
  const { close } = modal(`Commande n° ${db.numDoc(c)}`, `
    <div class="form two"><label>Fournisseur<select id="fo" ${modifiable ? '' : 'disabled'}>${options(db.all('fournisseurs').map((f) => [f.id, f.nom]), c.fournisseurId)}</select></label>
      <p class="muted">Statut : ${esc(STATUTS[c.statut][0])}</p></div>
    <table class="table"><thead><tr><th>Produit</th><th class="r">Stock</th><th class="r">Quantité</th><th class="r">Montant</th>${modifiable ? '<th></th>' : ''}</tr></thead><tbody id="lc"></tbody></table>
    ${modifiable ? `<div class="inline"><select id="ajout">${options(produits.map((p) => [p.id, p.nom]), '', { empty: 'Ajouter un produit…' })}</select></div>` : ''}
    <p class="total-line">Total estimé : <strong id="tot"></strong></p>
    <div class="actions"><button class="btn ghost" id="copy">Copier pour WhatsApp ou SMS</button>
      ${modifiable ? '<button class="btn ghost danger-t" id="suppr">Supprimer</button><button class="btn" id="envoyer">Marquer comme envoyée</button>' : ''}
      ${c.statut === 'envoyee' ? '<button class="btn" id="recv">Réceptionner</button>' : ''}</div>`, { wide: true, onClose: refresh });
  const b = $('.modal-body');
  const rendre = () => {
    $('#lc', b).innerHTML = c.lignes.map((l, i) => `<tr><td>${esc(l.nom)}</td><td class="r">${num(m.stockVendable(l.produitId))}</td>
      <td class="r">${modifiable ? `<input type="number" class="qty-in" min="1" value="${l.qte}" data-i="${i}">` : num(l.qte)}</td>
      <td class="r nowrap">${fcfa(l.qte * (l.prixAchat || 0))}</td>${modifiable ? `<td><button class="icon-btn" data-del="${i}" aria-label="Retirer">${ICONES.poubelle}</button></td>` : ''}</tr>`).join('');
    $('#tot', b).textContent = fcfa(c.lignes.reduce((s, l) => s + l.qte * (l.prixAchat || 0), 0));
  };
  rendre();
  const save = () => db.put('commandes', c);
  $('#lc', b).onchange = (e) => { const i = e.target.dataset.i; if (i !== undefined) { c.lignes[i].qte = Math.max(1, Number(e.target.value) || 1); save(); rendre(); } };
  $('#lc', b).onclick = (e) => { const d = e.target.closest('[data-del]'); if (d) { c.lignes.splice(d.dataset.del, 1); save(); rendre(); } };
  $('#ajout', b) && ($('#ajout', b).onchange = (e) => { const p = db.get('produits', e.target.value); if (p && !c.lignes.some((l) => l.produitId === p.id)) { c.lignes.push({ produitId: p.id, nom: p.nom, qte: Math.max(1, m.besoinCommande(p) || p.seuilMin || 1), prixAchat: p.prixAchat }); save(); rendre(); } e.target.value = ''; });
  $('#fo', b).onchange = (e) => { const f = db.get('fournisseurs', e.target.value); c.fournisseurId = f.id; c.fournisseur = f.nom; save(); };
  $('#copy', b).onclick = () => copier(texteCommande(c));
  $('#suppr', b) && ($('#suppr', b).onclick = () => { db.remove('commandes', c.id); close(); refresh(); });
  $('#envoyer', b) && ($('#envoyer', b).onclick = () => { if (!c.lignes.length) return toast('La commande est vide', 'warn'); c.statut = 'envoyee'; c.dateEnvoi = new Date().toISOString(); save(); m.audit('commande envoyée', `n° ${db.numDoc(c)}`); close(); toast('Commande marquée comme envoyée'); refresh(); });
  $('#recv', b) && ($('#recv', b).onclick = () => { close(); recevoir(c.id, refresh); });
}

function recevoir(id, refresh) {
  const c = db.get('commandes', id);
  modal(`Réception de la commande n° ${db.numDoc(c)}`, `<form id="f">
    <p class="muted">Pour chaque ligne, saisissez ce qui est réellement arrivé : quantité, numéro de lot et date de péremption imprimés sur la boîte.</p>
    <div class="scroll"><table class="table"><thead><tr><th>Produit</th><th class="r">Commandé</th><th>Reçu</th><th>N° de lot</th><th>Péremption</th><th>Prix d'achat</th></tr></thead><tbody>
    ${c.lignes.map((l, i) => `<tr><td>${esc(l.nom)}</td><td class="r">${num(l.qte)}</td>
      <td><input type="number" class="qty-in" name="q${i}" min="0" value="${l.qte}"></td><td><input name="l${i}" class="lot-in" placeholder="Lot"></td>
      <td><input type="date" name="p${i}" min="${today()}"></td><td><input type="number" class="qty-in" name="a${i}" min="0" value="${l.prixAchat || 0}"></td></tr>`).join('')}
    </tbody></table></div>
    <div class="actions"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Valider la réception</button></div></form>`, {
    wide: true,
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => {
      e.preventDefault();
      const d = formData(e.target);
      const manque = c.lignes.findIndex((l, i) => d['q' + i] > 0 && (!d['l' + i] || !d['p' + i]));
      if (manque >= 0) return toast(`Lot et péremption manquants pour ${c.lignes[manque].nom}`, 'warn');
      c.lignes.forEach((l, i) => {
        l.qteRecue = d['q' + i] || 0;
        if (!l.qteRecue) return;
        m.entreeLot({ produitId: l.produitId, numero: d['l' + i], peremption: d['p' + i], qte: l.qteRecue, prixAchat: d['a' + i], fournisseurId: c.fournisseurId, refId: c.id });
        const p = db.get('produits', l.produitId);
        if (d['a' + i] && d['a' + i] !== p.prixAchat) { p.prixAchat = d['a' + i]; db.put('produits', p); }
      });
      c.statut = 'recue'; c.dateReception = new Date().toISOString(); db.put('commandes', c);
      const ecarts = c.lignes.filter((l) => l.qteRecue !== l.qte).length;
      m.audit('commande reçue', `n° ${db.numDoc(c)}, ${ecarts} écart(s)`);
      close(); toast(ecarts ? `Réception enregistrée, ${ecarts} écart(s) avec la commande` : 'Réception enregistrée, conforme'); refresh();
    }; },
  });
}

function fournisseur(id, refresh) {
  const f = id ? db.get('fournisseurs', id) : { delai: 2, type: 'Grossiste privé' };
  modal(id ? 'Modifier le fournisseur' : 'Nouveau fournisseur', `<form id="f" class="form two">
    <label class="full">Nom<input name="nom" value="${esc(f.nom || '')}" required></label>
    <label>Type<select name="type">${options([['Public', 'Public (PPM)'], ['Grossiste privé', 'Grossiste privé'], ['Laboratoire', 'Laboratoire']], f.type)}</select></label>
    <label>Téléphone<input name="telephone" value="${esc(f.telephone || '')}" inputmode="tel"></label>
    <label>Délai de livraison (jours)<input type="number" name="delai" min="0" value="${f.delai ?? ''}"></label>
    <div class="actions full"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => { e.preventDefault(); db.put('fournisseurs', { ...f, ...formData(e.target) }); close(); refresh(); }; },
  });
}

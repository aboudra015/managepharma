// Clients (crédit, historique) et tiers payant (taux, bordereaux, règlements).
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, fcfa, modal, toast, options, formData, dateFr, pill, copier, telecharger } from '../ui.js';
import { ICONES } from '../icones.js';
import { montrerTicket } from './caisse.js';

let onglet = 'clients';
export default function clients(el) {
  el.innerHTML = `
  <header class="page-head"><h1>Clients et tiers payant</h1>
    <button class="btn" id="add">${ICONES.plus} ${onglet === 'clients' ? 'Nouveau client' : 'Nouvel organisme'}</button></header>
  <div class="toolbar"><div class="chips"><button class="chip ${onglet === 'clients' ? 'on' : ''}" data-o="clients">Clients</button><button class="chip ${onglet === 'tiers' ? 'on' : ''}" data-o="tiers">Assurances et mutuelles</button></div>
    ${onglet === 'clients' ? `<label class="search">${ICONES.recherche}<input id="q" type="search" placeholder="Nom ou téléphone" aria-label="Rechercher un client"></label>` : ''}</div>
  <div id="zone"></div>`;
  const refresh = () => clients(el);
  $$('.chip', el).forEach((c) => c.onclick = () => { onglet = c.dataset.o; refresh(); });
  $('#add', el).onclick = () => (onglet === 'clients' ? client(null, refresh) : tiers(null, refresh));
  if (onglet === 'clients') {
    const zone = $('#zone', el);
    const rendre = () => {
      const s = ($('#q', el).value || '').toLowerCase();
      const list = db.find('clients', (c) => !s || c.nom.toLowerCase().includes(s) || (c.telephone || '').replace(/\s/g, '').includes(s.replace(/\s/g, ''))).sort((a, b) => a.nom.localeCompare(b.nom));
      zone.innerHTML = `<div class="card scroll"><table class="table stack"><thead><tr><th>Client</th><th>Téléphone</th><th>Couverture</th><th class="r">Crédit dû</th><th></th></tr></thead><tbody>
      ${list.map((c) => { const t = db.get('tiers', c.tiersId); return `<tr><td><strong>${esc(c.nom)}</strong></td><td class="nowrap">${esc(c.telephone || '')}</td>
        <td>${t ? `${esc(t.nom)} <small>n° ${esc(c.numAssure)}</small>` : '—'}</td><td class="r nowrap">${c.solde ? `<b class="neg">${fcfa(c.solde)}</b>` : '—'}</td>
        <td class="r nowrap"><button class="link" data-h="${esc(c.id)}">Historique</button> ${c.solde ? `<button class="link" data-r="${esc(c.id)}">Encaisser</button>` : ''} <button class="link" data-e="${esc(c.id)}">Modifier</button></td></tr>`; }).join('')
        || '<tr><td colspan="5"><div class="empty">Aucun client.</div></td></tr>'}</tbody></table></div>`;
    };
    $('#q', el).oninput = rendre;
    zone.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e) client(b.dataset.e, refresh);
      if (b.dataset.r) rembourser(b.dataset.r, refresh);
      if (b.dataset.h) historique(b.dataset.h);
    };
    rendre();
  } else {
    const list = db.all('tiers');
    $('#zone', el).innerHTML = `<ul class="tiers-grid">${list.map((t) => {
      const dues = db.find('ventes', (v) => v.tiersId === t.id && !v.tiersRegle);
      const du = dues.reduce((s, v) => s + v.partTiers, 0);
      return `<li class="card"><div class="row-head"><h3>${esc(t.nom)}</h3>${pill(`${t.taux} %`, 'vert')}</div>
        <p class="muted">${esc(t.type)} · ${t.couverture === 'liste' ? 'médicaments remboursables seulement' : 'tous les produits'}</p>
        <p class="kpi-big sm">${fcfa(du)}</p><p class="muted">à encaisser sur ${dues.length} ventes</p>
        <div class="actions"><button class="btn ghost" data-e="${esc(t.id)}">Modifier</button><button class="btn" data-b="${esc(t.id)}" ${dues.length ? '' : 'disabled'}>Bordereau</button></div></li>`;
    }).join('')}</ul>`;
    $('#zone', el).onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e) tiers(b.dataset.e, refresh);
      if (b.dataset.b) bordereau(b.dataset.b, refresh);
    };
  }
}

function client(id, refresh) {
  const c = id ? db.get('clients', id) : { plafondCredit: 0, solde: 0 };
  modal(id ? 'Modifier le client' : 'Nouveau client', `<form id="f" class="form two">
    <label class="full">Nom et prénom<input name="nom" value="${esc(c.nom || '')}" required></label>
    <label>Téléphone<input name="telephone" value="${esc(c.telephone || '')}" inputmode="tel" placeholder="76 00 00 00"></label>
    <label>Plafond de crédit (FCFA)<input type="number" name="plafondCredit" min="0" step="500" value="${c.plafondCredit || 0}"></label>
    <label>Assurance ou mutuelle<select name="tiersId">${options(db.all('tiers').map((t) => [t.id, t.nom]), c.tiersId, { empty: 'Aucune' })}</select></label>
    <label>N° d'assuré<input name="numAssure" value="${esc(c.numAssure || '')}"></label>
    <div class="actions full"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => { e.preventDefault(); db.put('clients', { ...c, ...formData(e.target) }); close(); toast('Client enregistré'); refresh(); }; },
  });
}

function rembourser(id, refresh) {
  const c = db.get('clients', id);
  modal(`Encaisser le crédit de ${c.nom}`, `<form id="f" class="form">
    <p>Reste dû : <strong>${fcfa(c.solde)}</strong></p>
    <label>Montant reçu<input type="number" name="montant" min="1" step="1" max="${c.solde}" value="${c.solde}" required></label>
    <label>Moyen<select name="mode">${options([['especes', 'Espèces'], ['orange', 'Orange Money'], ['moov', 'Moov Money']], 'especes')}</select></label>
    <label>Référence (mobile money)<input name="ref"></label>
    <div class="actions"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Encaisser</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => {
      e.preventDefault(); const d = formData(e.target);
      c.solde = Math.max(0, c.solde - d.montant);
      c.reglements = [...(c.reglements || []), { date: new Date().toISOString(), ...d, par: m.utilisateur().nom }];
      db.put('clients', c); m.audit('règlement de crédit', `${c.nom} · ${d.montant} FCFA (${d.mode})`);
      close(); toast('Règlement enregistré'); refresh();
    }; },
  });
}

function historique(id) {
  const c = db.get('clients', id);
  const ventes = db.find('ventes', (v) => v.clientId === id).sort((a, b) => b.date.localeCompare(a.date));
  const { body } = modal(`Historique de ${c.nom}`, `<ul class="mvts">${ventes.map((v) => `<li class="clic" data-v="${esc(v.id)}"><span>${dateFr(v.date)}</span>
    <span>${esc(v.lignes.map((l) => l.nom.split(',')[0]).join(', '))}</span><b>${fcfa(v.total)}</b></li>`).join('') || '<li>Aucun achat.</li>'}</ul>
    ${(c.reglements || []).length ? `<h3>Règlements de crédit</h3><ul class="mvts">${c.reglements.map((r) => `<li><span>${dateFr(r.date)}</span><span>${esc(m.MODES[r.mode])}</span><b class="pos">${fcfa(r.montant)}</b></li>`).join('')}</ul>` : ''}`, { wide: true });
  body.onclick = (e) => { const li = e.target.closest('[data-v]'); if (li) montrerTicket(db.get('ventes', li.dataset.v)); };
}

function tiers(id, refresh) {
  const t = id ? db.get('tiers', id) : { type: 'Mutuelle', taux: 70, couverture: 'liste' };
  modal(id ? 'Modifier l\'organisme' : 'Nouvel organisme', `<form id="f" class="form two">
    <label class="full">Nom<input name="nom" value="${esc(t.nom || '')}" required></label>
    <label>Type<select name="type">${options([['AMO', 'AMO (CANAM)'], ['RAMED', 'RAMED (ANAM)'], ['Mutuelle', 'Mutuelle'], ['Assurance', 'Assurance privée']], t.type)}</select></label>
    <label>Taux de prise en charge (%)<input type="number" name="taux" min="0" max="100" value="${t.taux}" required></label>
    <label class="full">Produits couverts<select name="couverture">${options([['liste', 'Médicaments remboursables (liste)'], ['tout', 'Tous les produits']], t.couverture)}</select></label>
    <div class="actions full"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => { e.preventDefault(); db.put('tiers', { ...t, ...formData(e.target) }); close(); refresh(); }; },
  });
}

function bordereau(id, refresh) {
  const t = db.get('tiers', id);
  const dues = db.find('ventes', (v) => v.tiersId === id && !v.tiersRegle).sort((a, b) => a.date.localeCompare(b.date));
  const mois = [...new Set(dues.map((v) => v.date.slice(0, 7)))];
  const { body, close } = modal(`Bordereau ${t.nom}`, `
    <div class="toolbar"><label>Mois<select id="mois">${options(mois.map((x) => [x, x.split('-').reverse().join('/')]), mois[mois.length - 1])}</select></label></div>
    <div id="bz"></div>`, { wide: true });
  const rendre = () => {
    const mo = $('#mois', body).value;
    const list = dues.filter((v) => v.date.startsWith(mo));
    const tot = list.reduce((s, v) => s + v.partTiers, 0);
    $('#bz', body).innerHTML = `<div class="scroll"><table class="table"><thead><tr><th>Date</th><th>Vente</th><th>Assuré</th><th>N°</th><th class="r">Total</th><th class="r">Part ${esc(t.nom.split(' ')[0])}</th></tr></thead><tbody>
      ${list.map((v) => `<tr><td>${dateFr(v.date)}</td><td>${esc(db.numDoc(v))}</td><td>${esc(v.clientNom)}</td><td>${esc(v.numAssure)}</td><td class="r nowrap">${fcfa(v.total)}</td><td class="r nowrap">${fcfa(v.partTiers)}</td></tr>`).join('')}
      </tbody></table></div><p class="total-line">${list.length} ventes · à facturer <strong>${fcfa(tot)}</strong></p>
      <div class="actions"><button class="btn ghost" id="csv">Copier (tableur)</button><button class="btn ghost" id="dl">Télécharger CSV</button><button class="btn" id="regle">Marquer comme réglé</button></div>`;
    const csv = 'Date;Vente;Assuré;N° assuré;Total;Part tiers\n' + list.map((v) => [dateFr(v.date), db.numDoc(v), v.clientNom, v.numAssure, v.total, v.partTiers].join(';')).join('\n');
    $('#csv', body).onclick = () => copier(csv);
    $('#dl', body).onclick = () => telecharger(`bordereau-${t.nom.replace(/\W+/g, '-')}-${mo}.csv`, csv, 'text/csv');
    $('#regle', body).onclick = () => {
      list.forEach((v) => { v.tiersRegle = true; v.dateReglementTiers = new Date().toISOString(); db.put('ventes', v); });
      m.audit('bordereau réglé', `${t.nom} · ${mo} · ${tot} FCFA`);
      close(); toast(`${fcfa(tot)} encaissés auprès de ${t.nom}`); refresh();
    };
  };
  $('#mois', body).onchange = rendre;
  rendre();
}

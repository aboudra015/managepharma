// Stock : catalogue, lots, péremptions, ajustements et inventaire.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, fcfa, num, modal, toast, options, formData, today, dateFr, daysBetween, pill, confirmer } from '../ui.js';
import { ICONES } from '../icones.js';

const FILTRES = { tous: 'Tous', rupture: 'Ruptures', seuil: 'Sous le seuil', peremption: 'Péremption proche', perime: 'Lots périmés', classe: 'Produits classés' };
let filtre = 'tous';

export default function stock(el, ctx) {
  const peutModifier = ['titulaire', 'adjoint', 'stock'].includes(m.utilisateur().role);
  el.innerHTML = `
  <header class="page-head"><div><h1>Stock et lots</h1><p class="muted">Chaque boîte appartient à un lot daté. La caisse sort toujours le lot qui périme en premier.</p></div>
    ${peutModifier ? `<div class="actions"><button class="btn ghost" id="entree">Entrée de lot</button><button class="btn" id="nouveau">${ICONES.plus} Nouveau produit</button></div>` : ''}</header>
  <div class="toolbar">
    <label class="search">${ICONES.recherche}<input id="q" type="search" placeholder="Nom, DCI ou code-barres" aria-label="Filtrer"></label>
    <div class="chips">${Object.entries(FILTRES).map(([k, l]) => `<button class="chip ${k === filtre ? 'on' : ''}" data-f="${k}">${esc(l)}</button>`).join('')}</div>
  </div>
  <div class="card scroll"><table class="table stack" id="tbl"><thead><tr><th>Produit</th><th>Catégorie</th><th class="r">Stock</th><th>Prochaine péremption</th><th class="r">Prix</th><th>État</th></tr></thead><tbody></tbody></table></div>`;

  const t = today();
  const alerte = Number(db.params().alertePeremptionJours) || 90;
  function lignes() {
    const s = $('#q', el).value.trim().toLowerCase();
    const list = db.all('produits').filter((p) => {
      if (s && !(p.nom.toLowerCase().includes(s) || (p.dci || '').toLowerCase().includes(s) || p.codeBarre === s)) return false;
      const st = m.stockVendable(p.id); const per = m.prochainePeremption(p.id);
      return filtre === 'tous' || (filtre === 'rupture' && st === 0) || (filtre === 'seuil' && st > 0 && st <= p.seuilMin)
        || (filtre === 'peremption' && per && daysBetween(t, per) <= alerte) || (filtre === 'perime' && m.lotsDe(p.id).some((l) => m.estPerime(l)))
        || (filtre === 'classe' && m.estClasse(p));
    }).sort((a, b) => a.nom.localeCompare(b.nom));
    $('tbody', el).innerHTML = list.map((p) => {
      const e = m.etatProduit(p); const per = m.prochainePeremption(p.id);
      return `<tr data-id="${esc(p.id)}" class="clic ${p.actif ? '' : 'inactif'}"><td><strong>${esc(p.nom)}</strong><small class="block">${esc(p.dci || '')}${m.estClasse(p) ? ' · ' + esc(m.CLASSES[p.classe]) : ''}</small></td>
        <td>${esc(m.CATEGORIES[p.categorie])}</td><td class="r">${num(m.stockVendable(p.id))}</td>
        <td>${per ? `${dateFr(per)} <small>(${daysBetween(t, per)} j)</small>` : '—'}</td><td class="r nowrap">${fcfa(p.prixVente)}</td><td>${pill(e.label, e.code)}</td></tr>`;
    }).join('') || `<tr><td colspan="6"><div class="empty">Aucun produit pour ce filtre.</div></td></tr>`;
  }
  $('#q', el).oninput = lignes;
  $$('.chip', el).forEach((c) => c.onclick = () => { filtre = c.dataset.f; $$('.chip', el).forEach((x) => x.classList.toggle('on', x === c)); lignes(); });
  $('tbody', el).onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) fiche(tr.dataset.id, () => stock(el, ctx), peutModifier); };
  $('#nouveau', el) && ($('#nouveau', el).onclick = () => editer(null, () => stock(el, ctx)));
  $('#entree', el) && ($('#entree', el).onclick = () => entree(null, () => stock(el, ctx)));
  lignes();
}

function fiche(id, refresh, peutModifier) {
  const p = db.get('produits', id);
  const t = today();
  const lots = db.find('lots', (l) => l.produitId === id).sort((a, b) => a.peremption.localeCompare(b.peremption));
  const mvts = db.find('mouvements', (x) => x.produitId === id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const { close } = modal(p.nom, `
    <div class="facts"><div><small>DCI</small><strong>${esc(p.dci || '—')}</strong></div><div><small>Forme</small><strong>${esc(p.forme || '—')}</strong></div>
      <div><small>Classe</small><strong>${esc(m.CLASSES[p.classe])}</strong></div><div><small>Prix d'achat</small><strong>${fcfa(p.prixAchat)}</strong></div>
      <div><small>Prix de vente</small><strong>${fcfa(p.prixVente)}</strong></div><div><small>Plafond réglementé</small><strong>${p.prixPlafond ? fcfa(p.prixPlafond) : '—'}</strong></div>
      <div><small>Seuil minimum</small><strong>${num(p.seuilMin)}</strong></div><div><small>Remboursable AMO</small><strong>${p.remboursable ? 'Oui' : 'Non'}</strong></div></div>
    <h3>Lots</h3>
    <table class="table"><thead><tr><th>Lot</th><th>Péremption</th><th class="r">Quantité</th>${peutModifier ? '<th></th>' : ''}</tr></thead><tbody>
    ${lots.map((l) => `<tr class="${m.estPerime(l) ? 'perime' : ''}"><td>${esc(l.numero)}</td><td>${dateFr(l.peremption)} ${m.estPerime(l) ? pill('Périmé', 'rouge') : daysBetween(t, l.peremption) <= 90 ? pill(daysBetween(t, l.peremption) + ' j', 'orange') : ''}</td>
      <td class="r">${num(l.qte)}</td>${peutModifier ? `<td class="r"><button class="link" data-aj="${esc(l.id)}">${m.estPerime(l) && l.qte ? 'Retirer' : 'Ajuster'}</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="4">Aucun lot.</td></tr>'}
    </tbody></table>
    <h3>Derniers mouvements</h3>
    <ul class="mvts">${mvts.map((x) => `<li><span>${dateFr(x.date)}</span><span>${esc(x.motif || x.type)}</span><b class="${x.qte < 0 ? 'neg' : 'pos'}">${x.qte > 0 ? '+' : ''}${num(x.qte)}</b></li>`).join('') || '<li>Aucun mouvement.</li>'}</ul>
    ${peutModifier ? `<div class="actions"><button class="btn ghost" id="lot">Entrée de lot</button><button class="btn" id="edit">Modifier la fiche</button></div>` : ''}`, { wide: true });
  const b = $('.modal-body');
  $$('[data-aj]', b).forEach((x) => x.onclick = () => { close(); ajuster(x.dataset.aj, refresh); });
  $('#edit', b) && ($('#edit', b).onclick = () => { close(); editer(id, refresh); });
  $('#lot', b) && ($('#lot', b).onclick = () => { close(); entree(id, refresh); });
}

function ajuster(lotId, refresh) {
  const l = db.get('lots', lotId);
  const perime = m.estPerime(l);
  modal(`Ajuster le lot ${l.numero}`, `<form id="f" class="form">
    <p class="muted">Quantité enregistrée : ${num(l.qte)}. Saisissez la quantité réellement comptée.</p>
    <label>Quantité comptée<input type="number" name="qte" min="0" value="${perime ? 0 : l.qte}" required></label>
    <label>Motif<select name="motif">${options([['Inventaire', 'Inventaire'], ['Périmé retiré', 'Périmé retiré'], ['Casse', 'Casse'], ['Vol ou perte', 'Vol ou perte'], ['Retour fournisseur', 'Retour fournisseur'], ['Correction de saisie', 'Correction de saisie']], perime ? 'Périmé retiré' : 'Inventaire')}</select></label>
    <div class="actions"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => { e.preventDefault(); const d = formData(e.target); m.ajuster(lotId, d.qte, d.motif); close(); toast('Stock ajusté'); refresh(); }; },
  });
}

function entree(produitId, refresh) {
  const produits = db.find('produits', (p) => p.actif).sort((a, b) => a.nom.localeCompare(b.nom));
  modal('Entrée de lot', `<form id="f" class="form two">
    <label class="full">Produit<select name="produitId" required>${options(produits.map((p) => [p.id, p.nom]), produitId, { empty: 'Choisir…' })}</select></label>
    <label>N° de lot<input name="numero" required></label>
    <label>Date de péremption<input type="date" name="peremption" min="${today()}" required></label>
    <label>Quantité<input type="number" name="qte" min="1" required></label>
    <label>Prix d'achat unitaire<input type="number" name="prixAchat" min="0"></label>
    <label class="full">Fournisseur<select name="fournisseurId">${options(db.all('fournisseurs').map((f) => [f.id, f.nom]), '', { empty: '—' })}</select></label>
    <div class="actions full"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer l'entrée</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => {
      e.preventDefault(); const d = formData(e.target); const p = db.get('produits', d.produitId);
      m.entreeLot({ ...d, prixAchat: d.prixAchat ?? p.prixAchat });
      m.audit('entrée de lot', `${p.nom} · ${d.numero} · ${d.qte}`);
      close(); toast('Lot enregistré'); refresh();
    }; },
  });
}

function editer(id, refresh) {
  const p = id ? db.get('produits', id) : { categorie: 'generique', classe: 'libre', seuilMin: 10, actif: true, tva: 0, remboursable: true };
  modal(id ? 'Modifier le produit' : 'Nouveau produit', `<form id="f" class="form two">
    <label class="full">Nom commercial et présentation<input name="nom" value="${esc(p.nom || '')}" required></label>
    <label>DCI<input name="dci" value="${esc(p.dci || '')}"></label>
    <label>Forme<input name="forme" value="${esc(p.forme || '')}"></label>
    <label>Catégorie<select name="categorie">${options(Object.entries(m.CATEGORIES), p.categorie)}</select></label>
    <label>Classe réglementaire<select name="classe">${options(Object.entries(m.CLASSES), p.classe)}</select></label>
    <label>Code-barres<input name="codeBarre" value="${esc(p.codeBarre || '')}"></label>
    <label>N° AMM<input name="amm" value="${esc(p.amm || '')}"></label>
    <label>Prix d'achat (FCFA)<input type="number" name="prixAchat" min="0" value="${p.prixAchat ?? ''}" required></label>
    <label>Plafond réglementé (FCFA)<input type="number" name="prixPlafond" min="0" value="${p.prixPlafond ?? ''}"></label>
    <label>Prix de vente (FCFA)<span class="inline"><input type="number" name="prixVente" min="0" value="${p.prixVente ?? ''}" required><button type="button" class="link" id="calc">Calculer</button></span></label>
    <label>TVA (%)<input type="number" name="tva" min="0" max="30" value="${p.tva ?? 0}"></label>
    <label>Seuil minimum<input type="number" name="seuilMin" min="0" value="${p.seuilMin ?? 0}"></label>
    <div class="checks"><label class="check"><input type="checkbox" name="remboursable" ${p.remboursable ? 'checked' : ''}> Remboursable AMO</label>
      <label class="check"><input type="checkbox" name="essentiel" ${p.essentiel ? 'checked' : ''}> Médicament essentiel</label>
      <label class="check"><input type="checkbox" name="actif" ${p.actif ? 'checked' : ''}> Actif</label></div>
    <p id="err" class="pay-msg warn full" hidden></p>
    <div class="actions full">${id ? '<button type="button" class="btn ghost danger-t" id="del">Supprimer</button>' : ''}<button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    wide: true,
    onOpen: (b, close) => {
      const f = $('#f', b);
      $('#calc', b).onclick = () => { const d = formData(f); f.elements.prixVente.value = m.prixConseille(d); };
      $('#del', b) && ($('#del', b).onclick = () => {
        if (db.find('mouvements', (x) => x.produitId === id).length) return toast('Ce produit a un historique : décochez « Actif » plutôt que de le supprimer', 'warn');
        confirmer('Supprimer définitivement ce produit ?', () => { db.remove('produits', id); close(); refresh(); }, { danger: true, label: 'Supprimer' });
      });
      f.onsubmit = (e) => {
        e.preventDefault();
        const d = { ...p, ...formData(f) };
        const err = m.erreurPrix(d);
        if (err) { $('#err', b).hidden = false; $('#err', b).textContent = err; return; }
        db.put('produits', d); m.audit(id ? 'fiche produit modifiée' : 'produit créé', d.nom);
        close(); toast('Fiche enregistrée'); refresh();
      };
    },
  });
}

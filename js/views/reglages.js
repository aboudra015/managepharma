// Réglages : identité de l'officine, coefficients, sauvegarde et restauration.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, esc, modal, toast, formData, confirmer, copier, telecharger, num, today } from '../ui.js';
import { chargerDemo } from '../seed.js';

export default function reglages(el, ctx) {
  const p = db.params();
  const co = p.coefficients || {};
  el.innerHTML = `
  <header class="page-head"><h1>Réglages</h1></header>
  <section class="grid2">
  <form id="f" class="card form two">
    <h2 class="full">Officine</h2>
    <label class="full">Nom de la pharmacie<input name="nom" value="${esc(p.nom || '')}" required></label>
    <label class="full">Adresse<input name="adresse" value="${esc(p.adresse || '')}"></label>
    <label>Téléphone<input name="telephone" value="${esc(p.telephone || '')}"></label>
    <label>Pharmacien titulaire<input name="titulaire" value="${esc(p.titulaire || '')}"></label>
    <label>N° d'inscription à l'Ordre<input name="numeroOrdre" value="${esc(p.numeroOrdre || '')}"></label>
    <label class="check"><input type="checkbox" name="conventionCanam" ${p.conventionCanam ? 'checked' : ''}> Conventionnée CANAM</label>
    <h2 class="full">Prix et alertes</h2>
    <p class="muted full">Coefficient appliqué au prix d'achat pour proposer le prix de vente. Reportez les valeurs du dernier arrêté en vigueur ; le plafond saisi sur chaque produit reste prioritaire.</p>
    ${Object.entries(m.CATEGORIES).map(([k, l]) => `<label>Coefficient ${esc(l.toLowerCase())}<input type="number" step="0.01" min="1" name="coef_${k}" value="${co[k] ?? 1.3}"></label>`).join('')}
    <label>Objectif de ventes du jour (FCFA)<input type="number" step="5000" min="0" name="objectifJour" value="${p.objectifJour ?? 100000}"></label>
    <label>Alerte péremption (jours avant)<input type="number" min="7" name="alertePeremptionJours" value="${p.alertePeremptionJours ?? 90}"></label>
    <div class="actions full"><button type="button" class="btn ghost" id="recalc">Recalculer tous les prix</button><button class="btn">Enregistrer</button></div>
  </form>
  <div>
    <section class="card"><h2>Sauvegarde</h2>
      <p>Toutes les données de ce poste tiennent dans un fichier. Faites une copie chaque soir sur une clé USB.</p>
      <p class="muted">${num(db.count('ventes'))} ventes · ${num(db.count('produits'))} produits · ${num(db.count('lots'))} lots · ${num(db.count('sync'))} modifications en attente de synchronisation</p>
      <div class="actions"><button class="btn" id="exp">Télécharger la sauvegarde</button><button class="btn ghost" id="cp">Copier</button>
        <label class="btn ghost file">Restaurer…<input type="file" id="imp" accept=".json,application/json" hidden></label></div></section>
    <section class="card"><h2>Démarrage</h2>
      <p>${p.demo ? 'Vous utilisez les données de démonstration.' : 'Vous utilisez vos propres données.'}</p>
      <div class="actions"><button class="btn ghost danger-t" id="vider">Partir d'une base vide</button><button class="btn ghost" id="demo">Recharger la démonstration</button></div></section>
  </div></section>`;

  // Retour à l'écran de connexion sans recharger la page (les écritures en cours se terminent).
  const relancer = () => { m.deconnecter(); $('#app').innerHTML = ''; location.hash = ''; ctx.rafraichir(); };
  const f = $('#f', el);
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = formData(f);
    const coefficients = Object.fromEntries(Object.keys(m.CATEGORIES).map((k) => [k, d['coef_' + k]]));
    Object.keys(m.CATEGORIES).forEach((k) => delete d['coef_' + k]);
    db.saveParams({ ...db.params(), ...d, coefficients });
    m.audit('réglages modifiés'); toast('Réglages enregistrés'); ctx.rafraichir();
  };
  $('#recalc', el).onclick = () => confirmer('Recalculer le prix de vente de tous les produits avec les coefficients enregistrés ?', () => {
    let n = 0;
    for (const pr of db.all('produits')) { const v = m.prixConseille(pr); if (v !== pr.prixVente) { pr.prixVente = v; db.put('produits', pr); n++; } }
    m.audit('prix recalculés', `${n} produits`); toast(`${n} prix mis à jour`);
  });
  const dump = () => JSON.stringify(db.exportAll());
  $('#exp', el).onclick = () => telecharger(`sauvegarde-pharmacie-${today()}.json`, dump());
  $('#cp', el).onclick = () => copier(dump());
  $('#imp', el).onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      confirmer(`Remplacer toutes les données de ce poste par la sauvegarde du ${String(data.date || '').slice(0, 10)} ?`, () => {
        try { db.importAll(data); toast('Sauvegarde restaurée'); relancer(); } catch (err) { toast(err.message, 'err'); }
      }, { danger: true, label: 'Restaurer' });
    } catch { toast('Ce fichier n\'est pas une sauvegarde lisible', 'err'); }
  };
  $('#demo', el).onclick = () => confirmer('Effacer les données et recharger la démonstration ?', () => { chargerDemo(); relancer(); }, { danger: true, label: 'Recharger' });
  $('#vider', el).onclick = () => confirmer('Tout effacer pour démarrer avec vos vraies données ? Un compte titulaire (PIN 0000) sera créé, à changer aussitôt.', () => {
    const keep = db.params();
    db.clearAll();
    db.saveParams({ nom: keep.nom, adresse: keep.adresse, telephone: keep.telephone, titulaire: keep.titulaire, coefficients: keep.coefficients, objectifJour: keep.objectifJour, alertePeremptionJours: 90, compteurs: {}, demo: false });
    db.put('users', { nom: keep.titulaire || 'Pharmacien titulaire', role: 'titulaire', pin: '0000', couleur: '#0b7a55', actif: true });
    [['AMO – CANAM (INPS)', 'AMO', 70], ['AMO – CANAM (CMSS)', 'AMO', 70], ['RAMED – ANAM', 'RAMED', 100]].forEach(([nom, type, taux]) => db.put('tiers', { nom, type, taux, couverture: 'liste' }));
    db.put('fournisseurs', { nom: 'PPM – Pharmacie Populaire du Mali', type: 'Public', delai: 3 });
    relancer();
  }, { danger: true, label: 'Tout effacer' });
}

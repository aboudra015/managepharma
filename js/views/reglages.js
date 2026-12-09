// Réglages : identité de l'officine, coefficients, sauvegarde et restauration.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, esc, modal, toast, formData, confirmer, copier, telecharger, num, today } from '../ui.js';
import { chargerDemo } from '../seed.js';
import * as sync from '../sync.js';

export default function reglages(el, ctx) {
  const p = db.params();
  const co = p.coefficients || {};
  const cfg = db.config();
  const defautUrl = /^https?:/.test(location.protocol) && !/claude|usercontent/.test(location.host) ? location.origin : '';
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
    <form class="card form two" id="srv"><h2 class="full">Serveur de la pharmacie</h2>
      <p class="muted full">Pour que plusieurs postes partagent les mêmes données. Sans serveur, ce poste fonctionne seul.</p>
      <label class="full">Adresse du serveur<input name="url" value="${esc(cfg.url || defautUrl)}" placeholder="http://192.168.1.10:8090" inputmode="url"></label>
      <label>Identifiant du poste<input name="email" value="${esc(cfg.email || '')}" placeholder="caisse-1@pharmacie.local" autocomplete="off"></label>
      <label>Mot de passe du poste<input type="password" name="motDePasse" value="${esc(cfg.motDePasse || '')}" autocomplete="new-password"></label>
      <label>Code du poste<input name="poste" value="${esc(cfg.poste || '')}" maxlength="3" placeholder="vide pour le poste principal, sinon B, C…"></label>
      <p class="muted">Le code préfixe les numéros de vente de ce poste (B-12), pour que deux caisses hors ligne n'utilisent jamais le même numéro.</p>
      ${cfg.url ? '' : `<label class="check full"><input type="checkbox" name="rejoindre"> Ce poste rejoint une pharmacie déjà sur le serveur : effacer ses données locales et tout récupérer</label>`}
      <p id="srv-etat" class="pay-msg full" hidden></p>
      <div class="actions full">${cfg.url ? '<button type="button" class="btn ghost danger-t" id="deco">Déconnecter</button><button type="button" class="btn ghost" id="now">Synchroniser maintenant</button>' : ''}<button type="button" class="btn ghost" id="test">Tester</button><button class="btn">Enregistrer</button></div>
    </form>
    <section class="card"><h2>Sauvegarde</h2>
      <p>Toutes les données de ce poste tiennent dans un fichier. Faites une copie chaque soir sur une clé USB.</p>
      <p class="muted">${num(db.count('ventes'))} ventes · ${num(db.count('produits'))} produits · ${num(db.count('lots'))} lots ${cfg.url ? `· ${num(sync.enAttente())} modification(s) en attente d'envoi au serveur` : ''}</p>
      <div class="actions"><button class="btn" id="exp">Télécharger la sauvegarde</button><button class="btn ghost" id="cp">Copier</button>
        <label class="btn ghost file">Restaurer…<input type="file" id="imp" accept=".json,application/json" hidden></label></div></section>
    <section class="card"><h2>Démarrage</h2>
      <p>${p.demo ? 'Vous utilisez les données de démonstration.' : 'Vous utilisez vos propres données.'}</p>
      <div class="actions"><button class="btn ghost danger-t" id="vider">Partir d'une base vide</button><button class="btn ghost" id="demo">Recharger la démonstration</button></div></section>
  </div></section>`;

  // Retour à l'écran de connexion sans recharger la page (les écritures en cours se terminent).
  const relancer = () => { m.deconnecter(); $('#app').innerHTML = ''; location.hash = ''; ctx.rafraichir(); };
  // ---- Serveur ----
  const srv = $('#srv', el);
  const etatSrv = (txt, ok) => { const e = $('#srv-etat', el); e.hidden = false; e.className = `pay-msg full ${ok ? 'ok' : 'warn'}`; e.textContent = txt; };
  const lireSrv = () => { const d = formData(srv); return { url: d.url.replace(/\/+$/, ''), email: d.email, motDePasse: d.motDePasse, poste: d.poste.toUpperCase(), rejoindre: d.rejoindre }; };
  const resume = () => sync.etat.erreur ? `Dernière tentative en échec : ${sync.etat.erreur}` : sync.etat.derniere ? `Synchronisé à ${sync.etat.derniere.toLocaleTimeString('fr-FR')} · ${sync.enAttente()} en attente` : `${sync.enAttente()} modification(s) en attente`;
  if (cfg.url) etatSrv(resume(), !sync.etat.erreur);
  $('#test', el).onclick = async () => {
    const d = lireSrv(); const avant = db.config();
    db.saveConfig({ ...avant, ...d }); sync.oublierSession();
    try { const n = await sync.tester(); etatSrv(`Connexion réussie : ${n} enregistrement(s) sur le serveur.`, true); }
    catch (e) { etatSrv(`Échec : ${e.message === 'Failed to fetch' ? 'serveur injoignable à cette adresse' : e.message}`, false); }
    finally { db.saveConfig(avant); sync.oublierSession(); }
  };
  srv.onsubmit = (e) => {
    e.preventDefault();
    const d = lireSrv();
    if (!d.url || !d.email || !d.motDePasse) return toast('Renseignez l\'adresse, l\'identifiant et le mot de passe', 'warn');
    const appliquer = () => {
      const { rejoindre, ...c } = d;
      const premiere = !db.config().url;
      if (rejoindre) db.clearAll(); else if (premiere) db.toutMarquer();
      db.saveConfig({ ...c, dernierRecu: rejoindre ? '' : db.config().dernierRecu || '' });
      sync.oublierSession();
      m.audit('serveur configuré', c.url);
      if (rejoindre) { relancer(); sync.demarrer(() => ctx.rafraichir()); }
      else { sync.demarrer(() => ctx.rafraichir()); toast('Serveur enregistré, synchronisation lancée'); reglages(el, ctx); }
    };
    if (d.rejoindre) confirmer('Effacer toutes les données de ce poste et récupérer celles du serveur ?', appliquer, { danger: true, label: 'Effacer et récupérer' });
    else appliquer();
  };
  $('#now', el) && ($('#now', el).onclick = async () => { etatSrv('Synchronisation…', true); await sync.synchroniser(); etatSrv(resume(), !sync.etat.erreur); });
  $('#deco', el) && ($('#deco', el).onclick = () => confirmer('Arrêter la synchronisation sur ce poste ? Les données locales sont conservées.', () => { db.saveConfig({}); sync.oublierSession(); location.hash = '#reglages'; reglages(el, ctx); }));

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
    db.saveParams({ nom: keep.nom, adresse: keep.adresse, telephone: keep.telephone, titulaire: keep.titulaire, coefficients: keep.coefficients, objectifJour: keep.objectifJour, alertePeremptionJours: 90, demo: false });
    db.put('users', { nom: keep.titulaire || 'Pharmacien titulaire', role: 'titulaire', pin: '0000', couleur: '#0b7a55', actif: true });
    [['AMO – CANAM (INPS)', 'AMO', 70], ['AMO – CANAM (CMSS)', 'AMO', 70], ['RAMED – ANAM', 'RAMED', 100]].forEach(([nom, type, taux]) => db.put('tiers', { nom, type, taux, couverture: 'liste' }));
    db.put('fournisseurs', { nom: 'PPM – Pharmacie Populaire du Mali', type: 'Public', delai: 3 });
    relancer();
  }, { danger: true, label: 'Tout effacer' });
}

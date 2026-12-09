// Rapports : chiffre d'affaires, marge, moyens de paiement, top produits, stock dormant, clôture de caisse.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, fcfa, num, modal, toast, today, addDays, dateFr, dayOf, formData, copier, telecharger } from '../ui.js';

const PERIODES = { jour: ['Aujourd\'hui', 0], semaine: ['7 jours', 6], mois: ['30 jours', 29] };
let periode = 'semaine';

const barres = (rows, total) => `<ul class="hbars">${rows.map(([l, v, extra = '']) => `<li><span class="hb-l">${esc(l)}</span>
  <span class="hb-t"><i style="width:${total ? (v / total) * 100 : 0}%"></i></span><span class="hb-v">${fcfa(v)}${extra}</span></li>`).join('')}</ul>`;

export default function rapports(el) {
  const t = today();
  const debut = addDays(t, -PERIODES[periode][1]);
  const ventes = m.ventesEntre(debut, t);
  const ca = ventes.reduce((s, v) => s + v.total, 0);
  const mg = m.marge(ventes);

  const parMode = {};
  for (const v of ventes) {
    if (v.partTiers) parMode['Tiers payant'] = (parMode['Tiers payant'] || 0) + v.partTiers;
    for (const p of v.paiements) parMode[m.MODES[p.mode]] = (parMode[m.MODES[p.mode]] || 0) + p.montant;
  }
  const parVendeur = {};
  for (const v of ventes) parVendeur[v.vendeur || '—'] = (parVendeur[v.vendeur || '—'] || 0) + v.total;
  const parProduit = {};
  for (const v of ventes) for (const l of v.lignes) { const x = parProduit[l.produitId] ||= { nom: l.nom, qte: 0, ca: 0 }; x.qte += l.qte; x.ca += l.total; }
  const top = Object.values(parProduit).sort((a, b) => b.ca - a.ca).slice(0, 10);

  const depuis60 = addDays(t, -60);
  const vendus60 = new Set(m.ventesEntre(depuis60, t).flatMap((v) => v.lignes.map((l) => l.produitId)));
  const dormants = db.find('produits', (p) => p.actif && m.stockTotal(p.id) > 0 && !vendus60.has(p.id))
    .map((p) => ({ p, val: m.lotsDe(p.id).reduce((s, l) => s + l.qte * (l.prixAchat || 0), 0) })).sort((a, b) => b.val - a.val);

  el.innerHTML = `
  <header class="page-head"><h1>Rapports</h1><div class="actions"><button class="btn ghost" id="csv">Exporter les ventes (CSV)</button><button class="btn" id="cloture">Clôture de caisse</button></div></header>
  <div class="toolbar"><div class="chips">${Object.entries(PERIODES).map(([k, [l]]) => `<button class="chip ${k === periode ? 'on' : ''}" data-p="${k}">${esc(l)}</button>`).join('')}</div>
    <p class="muted">Du ${dateFr(debut)} au ${dateFr(t)}</p></div>
  <section class="kpis four">
    <div class="kpi"><span class="kpi-l">Chiffre d'affaires</span><strong>${fcfa(ca)}</strong></div>
    <div class="kpi"><span class="kpi-l">Marge brute</span><strong>${fcfa(mg)}</strong><small>${ca ? Math.round((mg / ca) * 100) : 0} % du CA</small></div>
    <div class="kpi"><span class="kpi-l">Ventes</span><strong>${num(ventes.length)}</strong></div>
    <div class="kpi"><span class="kpi-l">Panier moyen</span><strong>${fcfa(ventes.length ? ca / ventes.length : 0)}</strong></div>
  </section>
  <section class="grid2">
    <div class="card"><h2>Encaissements par moyen</h2>${barres(Object.entries(parMode).sort((a, b) => b[1] - a[1]), ca)}</div>
    <div class="card"><h2>Ventes par membre de l'équipe</h2>${barres(Object.entries(parVendeur).sort((a, b) => b[1] - a[1]), Math.max(...Object.values(parVendeur), 1))}</div>
  </section>
  <section class="grid2">
    <div class="card"><h2>Produits les plus vendus</h2>${top.length ? barres(top.map((x) => [x.nom, x.ca, ` · ${num(x.qte)} u.`]), top[0].ca) : '<p class="muted">Aucune vente.</p>'}</div>
    <div class="card"><h2>Stock dormant <small class="muted">(aucune vente depuis 60 jours)</small></h2>
      ${dormants.length ? `<ul class="mvts">${dormants.slice(0, 10).map((x) => `<li><span>${esc(x.p.nom)}</span><span>${num(m.stockTotal(x.p.id))} u.</span><b>${fcfa(x.val)}</b></li>`).join('')}</ul>` : '<p class="muted">Aucun produit dormant.</p>'}
      <p class="muted">Valeur des lots périmés à retirer : <strong>${fcfa(m.valeurPerimes())}</strong></p></div>
  </section>`;

  $$('.chip', el).forEach((c) => c.onclick = () => { periode = c.dataset.p; rapports(el); });
  $('#csv', el).onclick = () => {
    const csv = 'Date;Heure;N°;Vendeur;Client;Tiers;Total;Part tiers;Payé patient;Moyens\n' + ventes.sort((a, b) => a.date.localeCompare(b.date)).map((v) =>
      [dateFr(v.date), v.date.slice(11, 16), db.numDoc(v), v.vendeur, v.clientNom, v.tiersNom, v.total, v.partTiers, v.partPatient, v.paiements.map((p) => `${m.MODES[p.mode]} ${p.montant}`).join(' + ')].map((x) => String(x ?? '').replace(/;/g, ',')).join(';')).join('\n');
    modal('Exporter les ventes', `<p>${ventes.length} ventes du ${dateFr(debut)} au ${dateFr(t)}.</p><div class="actions"><button class="btn ghost" id="c">Copier</button><button class="btn" id="d">Télécharger</button></div>`, {
      onOpen: (b) => { $('#c', b).onclick = () => copier(csv); $('#d', b).onclick = () => telecharger(`ventes-${debut}-${t}.csv`, csv, 'text/csv'); },
    });
  };
  $('#cloture', el).onclick = () => cloture(() => rapports(el));
}

function cloture(refresh) {
  const t = today();
  const ventes = m.ventesEntre(t, t);
  const somme = (mode) => ventes.reduce((s, v) => s + v.paiements.filter((p) => p.mode === mode).reduce((a, p) => a + p.montant, 0), 0);
  const reglementsEspeces = db.all('clients').flatMap((c) => c.reglements || []).filter((r) => r.mode === 'especes' && dayOf(r.date) === t).reduce((s, r) => s + r.montant, 0);
  const deja = db.find('caisses', (c) => c.jour === t)[0];
  const theorique = somme('especes') + reglementsEspeces;
  modal('Clôture de caisse du jour', `<form id="f" class="form">
    <ul class="mvts"><li><span>Ventes en espèces</span><b>${fcfa(somme('especes'))}</b></li><li><span>Crédits remboursés en espèces</span><b>${fcfa(reglementsEspeces)}</b></li>
      <li><span>Orange Money (à vérifier sur le relevé)</span><b>${fcfa(somme('orange'))}</b></li><li><span>Moov Money (à vérifier sur le relevé)</span><b>${fcfa(somme('moov'))}</b></li>
      <li><span>Ventes à crédit</span><b>${fcfa(somme('credit'))}</b></li></ul>
    <label>Fond de caisse à l'ouverture<input type="number" name="fond" min="0" step="1" value="${deja?.fond ?? 10000}" required></label>
    <label>Espèces comptées dans le tiroir<input type="number" name="compte" min="0" step="1" value="${deja?.compte ?? ''}" required></label>
    <p id="ecart" class="pay-msg"></p>
    <div class="actions"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer la clôture</button></div></form>`, {
    onOpen: (b, close) => {
      const f = $('#f', b);
      const maj = () => { const d = formData(f); if (d.compte == null) return; const e = d.compte - (d.fond + theorique);
        const p = $('#ecart', b); p.className = `pay-msg ${e === 0 ? 'ok' : 'warn'}`; p.textContent = e === 0 ? 'Caisse juste : zéro écart.' : `Écart de ${e > 0 ? '+' : ''}${fcfa(e)} (attendu ${fcfa(d.fond + theorique)})`; };
      f.oninput = maj; maj();
      f.onsubmit = (e) => { e.preventDefault(); const d = formData(f); const ecart = d.compte - (d.fond + theorique);
        db.put('caisses', { ...(deja || {}), jour: t, fond: d.fond, compte: d.compte, theorique, ecart, par: m.utilisateur().nom, date: new Date().toISOString() });
        m.audit('clôture de caisse', `écart ${ecart} FCFA`); close(); toast(ecart === 0 ? 'Clôture enregistrée, caisse juste' : 'Clôture enregistrée avec un écart', ecart === 0 ? 'ok' : 'warn'); refresh(); };
    },
  });
}

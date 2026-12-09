// Tableau de bord : la journée en un coup d'œil, objectif d'équipe et alertes.
import * as db from '../store.js';
import * as m from '../metier.js';
import { esc, fcfa, num, today, addDays, dateFr, daysBetween, dayOf } from '../ui.js';

function salutation() {
  const h = new Date().getHours();
  return h < 12 ? 'I ni sɔgɔma — bonjour' : h < 18 ? 'I ni tile — bon après-midi' : 'I ni wula — bonsoir';
}

export default function accueil(el, ctx) {
  const u = m.utilisateur();
  const p = db.params();
  const t = today();
  const vJour = m.ventesEntre(t, t);
  const ca = vJour.reduce((s, v) => s + v.total, 0);
  const obj = p.objectifJour || 100000;
  const pct = Math.min(100, Math.round((ca / obj) * 100));
  const hier = m.ventesEntre(addDays(t, -1), addDays(t, -1)).reduce((s, v) => s + v.total, 0);
  const creances = db.find('ventes', (v) => v.tiersId && !v.tiersRegle).reduce((s, v) => s + v.partTiers, 0);
  const credits = db.all('clients').reduce((s, c) => s + (c.solde || 0), 0);

  const produits = db.find('produits', (x) => x.actif);
  const etats = produits.map((x) => ({ p: x, e: m.etatProduit(x) }));
  const rouges = etats.filter((x) => x.e.code === 'rouge');
  const oranges = etats.filter((x) => x.e.code === 'orange');

  // 14 derniers jours
  const jours = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const parJour = Object.fromEntries(jours.map((j) => [j, 0]));
  for (const v of m.ventesEntre(jours[0], t)) parJour[dayOf(v.date)] += v.total;
  const max = Math.max(obj, ...Object.values(parJour));

  // Badges d'équipe : se gagnent, se perdent, motivent.
  const perimesEnRayon = db.all('lots').some((l) => l.qte > 0 && m.estPerime(l));
  const joursObjectif = jours.slice(0, 13).filter((j) => parJour[j] >= obj).length;
  const badges = [
    { ok: !perimesEnRayon, t: 'Rayon sain', d: perimesEnRayon ? 'Des lots périmés sont encore en stock' : 'Aucun lot périmé en stock' },
    { ok: rouges.filter((x) => x.e.label === 'Rupture').length === 0, t: 'Zéro rupture', d: 'Tous les produits actifs sont disponibles' },
    { ok: joursObjectif >= 7, t: 'Série gagnante', d: `${joursObjectif} jours sur 13 au-dessus de l'objectif` },
    { ok: pct >= 100, t: 'Objectif du jour', d: pct >= 100 ? 'Atteint, bravo à l\'équipe' : `Encore ${fcfa(obj - ca)}` },
  ];

  const R = 54, C = 2 * Math.PI * R;
  el.innerHTML = `
  <header class="page-head"><div><p class="eyebrow">${esc(salutation())}</p><h1>${esc(u.nom.split(' ').slice(0, 2).join(' '))}, voici la journée</h1></div>
    <a class="btn big" href="#caisse">Nouvelle vente</a></header>
  <section class="hero">
    <div class="gauge-card ${pct >= 100 ? 'win' : ''}">
      <svg viewBox="0 0 140 140" class="gauge" role="img" aria-label="Objectif du jour atteint à ${pct} %">
        <circle cx="70" cy="70" r="${R}" class="track"/>
        <circle cx="70" cy="70" r="${R}" class="fill" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}" transform="rotate(-90 70 70)"/>
        <text x="70" y="68" text-anchor="middle" class="g-pct">${pct} %</text>
        <text x="70" y="88" text-anchor="middle" class="g-lbl">de l'objectif</text>
      </svg>
      <div><p class="kpi-l">Chiffre d'affaires du jour</p><p class="kpi-big">${fcfa(ca)}</p>
        <p class="muted">Objectif ${fcfa(obj)} · hier ${fcfa(hier)}</p>
        <p class="muted">${vJour.length} ventes · panier moyen ${fcfa(vJour.length ? ca / vJour.length : 0)}</p></div>
    </div>
    <div class="kpis">
      <a class="kpi" href="#clients"><span class="kpi-l">À encaisser auprès des assurances</span><strong>${fcfa(creances)}</strong></a>
      <a class="kpi" href="#clients"><span class="kpi-l">Crédits clients en cours</span><strong>${fcfa(credits)}</strong></a>
      <a class="kpi" href="#rapports"><span class="kpi-l">Valeur du stock (prix d'achat)</span><strong>${fcfa(m.valeurStock())}</strong></a>
      <a class="kpi ${m.valeurPerimes() ? 'bad' : ''}" href="#stock"><span class="kpi-l">Périmés à retirer</span><strong>${fcfa(m.valeurPerimes())}</strong></a>
    </div>
  </section>
  <section class="grid2">
    <div class="card">
      <h2>Ventes des 14 derniers jours</h2>
      <div class="bars" role="img" aria-label="Chiffre d'affaires par jour">
        <div class="goal" style="bottom:${(obj / max) * 100}%"><span>objectif</span></div>
        ${jours.map((j) => `<div class="bar ${parJour[j] >= obj ? 'hit' : ''} ${j === t ? 'now' : ''}" title="${dateFr(j)} : ${fcfa(parJour[j])}">
          <i style="height:${(parJour[j] / max) * 100}%"></i><small>${j.slice(8)}</small></div>`).join('')}
      </div>
    </div>
    <div class="card">
      <h2>Badges de l'équipe</h2>
      <ul class="badges">${badges.map((b) => `<li class="${b.ok ? 'ok' : ''}"><span class="medal" aria-hidden="true"></span><div><strong>${esc(b.t)}</strong><small>${esc(b.d)}</small></div></li>`).join('')}</ul>
    </div>
  </section>
  <section class="card">
    <h2>À traiter aujourd'hui <span class="count">${rouges.length + oranges.length}</span></h2>
    ${rouges.length + oranges.length ? `<ul class="alerts">${[...rouges, ...oranges].slice(0, 12).map(({ p: x, e }) => {
      const per = m.prochainePeremption(x.id);
      return `<li class="${e.code}"><span class="dot"></span><a href="#stock">${esc(x.nom)}</a><span class="pill ${e.code}">${esc(e.label)}</span>
        <small>${num(m.stockVendable(x.id))} en stock${per ? ` · péremption ${dateFr(per)} (${daysBetween(t, per)} j)` : ''}</small></li>`;
    }).join('')}</ul>` : '<p class="muted">Rien à signaler : tout est en ordre.</p>'}
  </section>`;
}

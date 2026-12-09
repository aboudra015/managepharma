// Point d'entrée : connexion, menu, navigation par #ancre.

import * as db from './store.js';
import * as m from './metier.js';
import { chargerDemo } from './seed.js';
import { $, $$, esc, toast } from './ui.js';
import { ICONES } from './icones.js';
import * as sync from './sync.js';
import accueil from './views/accueil.js';
import caisse from './views/caisse.js';
import stock from './views/stock.js';
import ordonnances from './views/ordonnances.js';
import commandes from './views/commandes.js';
import clients from './views/clients.js';
import rapports from './views/rapports.js';
import equipe from './views/equipe.js';
import reglages from './views/reglages.js';

// Ajouter un écran = une ligne ici + un fichier dans views/.
export const PAGES = [
  { id: 'accueil', label: 'Accueil', vue: accueil },
  { id: 'caisse', label: 'Caisse', vue: caisse },
  { id: 'stock', label: 'Stock et lots', vue: stock },
  { id: 'ordonnances', label: 'Ordonnances', vue: ordonnances },
  { id: 'commandes', label: 'Commandes', vue: commandes },
  { id: 'clients', label: 'Clients et tiers', vue: clients },
  { id: 'rapports', label: 'Rapports', vue: rapports },
  { id: 'equipe', label: 'Équipe', vue: equipe },
  { id: 'reglages', label: 'Réglages', vue: reglages },
];

const app = $('#app');

function ecranConnexion() {
  const p = db.params();
  const users = db.find('users', (u) => u.actif);
  app.innerHTML = `<main class="login">
    <section class="login-card">
      <div class="brand big">${ICONES.croix}<div><strong>Manager Pharma</strong><span>${esc(p.nom || 'Votre officine')}</span></div></div>
      <h1>Qui tient le comptoir ?</h1>
      ${users.length ? '' : '<p class="muted">Aucun compte sur ce poste pour l\'instant : récupération des données du serveur en cours…</p>'}
      <div class="user-grid">${users.map((u) => `<button class="user-tile" data-id="${esc(u.id)}" style="--c:${esc(u.couleur || '#0b7a55')}">
        <span class="avatar">${esc(u.nom.replace(/^Dr\s+/, '').split(' ').map((x) => x[0]).join('').slice(0, 2))}</span>
        <strong>${esc(u.nom)}</strong><small>${esc(m.ROLES[u.role]?.label || '')}</small></button>`).join('')}</div>
      <form id="pin-form" class="pin" hidden>
        <label for="pin">Code PIN de <span id="pin-nom"></span></label>
        <input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required>
        <button class="btn">Entrer</button>
      </form>
      ${p.demo ? '<p class="hint">Démonstration : codes PIN 1111, 2222, 3333, 4444 et 5555, dans l\'ordre des profils.</p>' : ''}
    </section></main>`;
  let choisi = null;
  $$('.user-tile').forEach((b) => b.onclick = () => {
    choisi = b.dataset.id;
    $$('.user-tile').forEach((x) => x.classList.toggle('on', x === b));
    $('#pin-form').hidden = false;
    $('#pin-nom').textContent = db.get('users', choisi).nom;
    $('#pin').value = ''; $('#pin').focus();
  });
  $('#pin-form').onsubmit = (e) => {
    e.preventDefault();
    if (m.connecter(choisi, $('#pin').value)) { location.hash = '#accueil'; afficher(); }
    else { toast('Code PIN incorrect', 'err'); $('#pin').value = ''; }
  };
}

function coquille() {
  const u = m.utilisateur();
  const pages = PAGES.filter((p) => m.autorise(p.id));
  app.innerHTML = `<div class="shell">
    <nav class="side" aria-label="Menu principal">
      <a class="brand" href="#accueil">${ICONES.croix}<div><strong>Manager Pharma</strong><span>${esc(db.params().nom || '')}</span></div></a>
      <div class="nav">${pages.map((p) => `<a href="#${p.id}" data-page="${p.id}">${ICONES[p.id] || ''}<span>${esc(p.label)}</span></a>`).join('')}</div>
      <div class="me"><span class="avatar sm" style="--c:${esc(u.couleur || '#0b7a55')}">${esc(u.nom.replace(/^Dr\s+/, '')[0])}</span>
        <div><strong>${esc(u.nom)}</strong><small>${esc(m.ROLES[u.role].label)}</small></div>
        <button class="icon-btn" id="logout" title="Changer d'utilisateur" aria-label="Changer d'utilisateur">${ICONES.sortie}</button></div>
    </nav>
    <div class="main-col">
      <div id="banner"></div>
      <main id="view" tabindex="-1"></main>
    </div></div>`;
  $('#logout').onclick = () => { m.deconnecter(); ecranConnexion(); };
  banniere();
}

function banniere() {
  if (!$('#banner')) return;
  const msgs = [];
  if (!db.persistent) msgs.push('Ce navigateur ne permet pas de conserver les données : elles seront perdues à la fermeture.');
  if (!navigator.onLine) msgs.push('Hors ligne : tout continue de fonctionner, la synchronisation reprendra au retour du réseau.');
  if (sync.configure()) {
    const att = sync.enAttente();
    if (sync.etat.erreur) msgs.push(`Synchronisation en pause (${sync.etat.erreur}) : la vente continue, ${att} modification(s) partiront au retour du serveur.`);
  }
  if (db.params().demo) msgs.push('Données de démonstration. Videz-les dans Réglages avant de démarrer pour de vrai.');
  $('#banner').innerHTML = msgs.map((t) => `<p class="banner">${esc(t)}</p>`).join('');
}

export function afficher() {
  if (!m.utilisateur()) return ecranConnexion();
  if (!$('.shell')) coquille();
  let id = location.hash.slice(1) || 'accueil';
  if (!m.autorise(id)) id = 'accueil';
  const page = PAGES.find((p) => p.id === id) || PAGES[0];
  $$('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.page === page.id));
  const view = $('#view');
  view.innerHTML = '';
  view.className = `view v-${page.id}`;
  page.vue(view, { rafraichir: afficher, aller: (p) => { location.hash = '#' + p; } });
  document.title = `${page.label} · Manager Pharma`;
}

// Sur mobile, les tableaux .stack affichent le nom de la colonne devant chaque cellule.
function etiqueterTableaux() {
  const obs = new MutationObserver(() => {
    for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

async function demarrer() {
  etiqueterTableaux();
  await db.init();
  if (!db.count('users') && !sync.configure()) chargerDemo();
  m.reprendreSession();
  window.addEventListener('hashchange', afficher);
  window.addEventListener('online', banniere);
  window.addEventListener('offline', banniere);
  afficher();
  // Données reçues d'un autre poste : on rafraîchit l'écran, sauf pendant une saisie.
  sync.surChangement(banniere);
  sync.demarrer(() => { if (!m.utilisateur()) { if (!document.querySelector('#pin-form:not([hidden])')) afficher(); } else if (!document.querySelector('.modal-wrap') && !/caisse/.test(location.hash)) afficher(); });
  // Mode hors ligne installable (refusé sans bruit dans les aperçus en bac à sable).
  try { if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
}

demarrer();

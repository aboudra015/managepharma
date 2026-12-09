// Synchronisation avec le serveur PocketBase de la pharmacie.
// Principe : chaque poste travaille seul (hors ligne) et, dès que le serveur répond,
//  1. envoie ses modifications en attente (file "sync"),
//  2. récupère celles des autres postes depuis le dernier passage.
// En cas de modification concurrente du même objet, la plus récente l'emporte,
// sauf pour les quantités des lots, toujours recalculées depuis le journal des mouvements
// (les mouvements ne sont jamais modifiés : deux caisses hors ligne ne perdent aucune boîte).

import * as db from './store.js';

const COLLECTION = 'enregistrements';
const PAR_PAGE = 200;
let token = null;
let enCours = null; // promesse de la synchronisation en cours
let minuterie = null;
export const etat = { derniere: null, erreur: null, envoyes: 0, recus: 0 };
const ecouteurs = new Set();
export const surChangement = (fn) => ecouteurs.add(fn);
const notifier = () => ecouteurs.forEach((fn) => { try { fn(etat); } catch {} });

export const configure = () => { const c = db.config(); return !!(c.url && c.email && c.motDePasse); };
export const enAttente = () => new Set(db.all('sync').map((s) => s.store + '/' + s.ref)).size;

// Identifiant serveur déterministe (15 caractères a-z0-9) tiré de « store/ref ».
function idServeur(store, ref) {
  const txt = `${store}/${ref}`;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < txt.length; i++) {
    const c = txt.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822507) >>> 0;
  }
  return h1.toString(36).padStart(7, '0') + h2.toString(36).padStart(7, '0') + 'p';
}

async function api(chemin, { method = 'GET', body } = {}, retente = true) {
  const { url } = db.config();
  const res = await fetch(url.replace(/\/+$/, '') + chemin, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if ((res.status === 401 || res.status === 403) && retente && !chemin.includes('auth-with-password')) { await connexion(); return api(chemin, { method, body }, false); }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) { const e = new Error(data?.message || `Erreur serveur ${res.status}`); e.status = res.status; throw e; }
  return data;
}

async function connexion() {
  const { email, motDePasse } = db.config();
  token = null;
  const r = await api('/api/collections/postes/auth-with-password', { method: 'POST', body: { identity: email, password: motDePasse } }, false);
  token = r.token;
}

export async function tester() {
  await connexion();
  const r = await api(`/api/collections/${COLLECTION}/records?perPage=1&fields=id`);
  return r.totalItems;
}

async function envoyer() {
  const file = db.all('sync').sort((a, b) => a.date.localeCompare(b.date));
  const parObjet = new Map(); // dernier état de chaque objet modifié
  for (const s of file) { const k = s.store + '/' + s.ref; const prev = parObjet.get(k); parObjet.set(k, { ...s, ids: [...(prev?.ids || []), s.id] }); }
  // Envoi par paquets de 100 en « upsert » (création ou mise à jour en une requête).
  const objets = [...parObjet.values()];
  for (let i = 0; i < objets.length; i += 100) {
    const paquet = objets.slice(i, i + 100);
    await api('/api/batch', { method: 'POST', body: { requests: paquet.map((s) => {
      const obj = db.get(s.store, s.ref);
      return { method: 'PUT', url: `/api/collections/${COLLECTION}/records`,
        body: { id: idServeur(s.store, s.ref), store: s.store, ref: s.ref, data: obj || null, supprime: !obj, poste: db.poste(), maj: obj?.maj || new Date().toISOString() } };
    }) } });
    db.retirerDeLaFile(paquet.flatMap((s) => s.ids));
    etat.envoyes += paquet.length;
    notifier();
  }
}

async function recevoir() {
  const c = db.config();
  let depuis = c.dernierRecu || '';
  let page = 1, total = 1, touche = false;
  const enAttenteLocal = new Set(db.all('sync').map((s) => s.store + '/' + s.ref));
  while (page <= total) {
    const filtre = depuis ? `&filter=${encodeURIComponent(`updated>"${depuis}"`)}` : '';
    const r = await api(`/api/collections/${COLLECTION}/records?sort=updated&perPage=${PAR_PAGE}&page=${page}${filtre}&skipTotal=0`);
    total = r.totalPages || 1;
    for (const rec of r.items) {
      const local = db.get(rec.store, rec.ref);
      // Une modification locale pas encore envoyée et plus récente reste prioritaire.
      if (enAttenteLocal.has(rec.store + '/' + rec.ref) && local && (local.maj || '') > (rec.maj || '')) continue;
      if (rec.supprime) db.supprimerDistant(rec.store, rec.ref);
      else if (rec.data && (!local || (rec.data.maj || '') >= (local.maj || ''))) db.appliquerDistant(rec.store, rec.data);
      if (rec.updated > (c.dernierRecu || '')) c.dernierRecu = rec.updated;
      etat.recus++; touche = true;
    }
    page++;
  }
  db.saveConfig({ ...db.config(), dernierRecu: c.dernierRecu });
  if (touche) recalculerLots();
  return touche;
}

// Quantité d'un lot = somme de ses mouvements (entrées, ventes, ajustements).
export function recalculerLots() {
  const somme = new Map();
  for (const m of db.all('mouvements')) if (m.lotId) somme.set(m.lotId, (somme.get(m.lotId) || 0) + m.qte);
  for (const lot of db.all('lots')) {
    const q = somme.get(lot.id) ?? lot.qte;
    if (q !== lot.qte) db.appliquerDistant('lots', { ...lot, qte: q });
  }
}

export function synchroniser() {
  if (enCours) return enCours; // déjà en cours : on attend la même
  if (!configure() || !navigator.onLine) return Promise.resolve(false);
  enCours = passe().finally(() => { enCours = null; });
  return enCours;
}

async function passe() {
  let change = false;
  try {
    if (!token) await connexion();
    await envoyer();
    change = await recevoir();
    etat.derniere = new Date(); etat.erreur = null;
  } catch (e) {
    etat.erreur = e.message === 'Failed to fetch' ? 'Serveur injoignable' : e.message;
  } finally { notifier(); }
  return change;
}

// Lancement automatique : toutes les 30 secondes et au retour du réseau.
export function demarrer(onDonneesRecues) {
  clearInterval(minuterie);
  if (!configure()) return;
  const tour = async () => { if (await synchroniser()) onDonneesRecues?.(); };
  minuterie = setInterval(tour, 30000);
  window.onlineSync && window.removeEventListener('online', window.onlineSync);
  window.onlineSync = tour;
  window.addEventListener('online', tour);
  tour();
}

export function oublierSession() { token = null; }

// Stockage local hors ligne.
// Toutes les données sont gardées en mémoire (petits volumes pour une officine)
// et recopiées dans IndexedDB à chaque écriture. Si IndexedDB est indisponible,
// l'application marche quand même, mais sans conserver les données.

const DB_NAME = 'manager-pharma'; // identifiant technique conservé (données existantes)
const DB_VERSION = 1;
export const STORES = [
  'produits', 'lots', 'mouvements', 'ventes', 'ordonnances', 'fournisseurs',
  'commandes', 'clients', 'tiers', 'users', 'caisses', 'audit', 'params', 'sync',
];

const cache = Object.fromEntries(STORES.map((s) => [s, new Map()]));
let idb = null;
export let persistent = false;

function openIdb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

function readAll(store) {
  return new Promise((resolve) => {
    try {
      const req = idb.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

export async function init() {
  idb = await openIdb();
  persistent = !!idb;
  if (!idb) return;
  for (const s of STORES) for (const row of await readAll(s)) cache[s].set(row.id, row);
}

function write(store, op, value) {
  if (!idb) return;
  try {
    const os = idb.transaction(store, 'readwrite').objectStore(store);
    op === 'put' ? os.put(value) : op === 'delete' ? os.delete(value) : os.clear();
  } catch (e) { console.warn('IndexedDB', e); }
}

// Identifiant unique généré sur le poste : deux caisses hors ligne ne se marchent jamais dessus.
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const all = (store) => [...cache[store].values()];
export const get = (store, id) => cache[store].get(id);
export const find = (store, fn) => all(store).filter(fn);
export const count = (store) => cache[store].size;

// File des modifications à envoyer au serveur de la pharmacie (voir sync.js).
function aSynchroniser(store, ref) {
  if (store === 'sync') return;
  const s = { id: uid(), store, ref, date: new Date().toISOString() };
  cache.sync.set(s.id, s);
  write('sync', 'put', s);
}

export function put(store, obj) {
  if (!obj.id) obj.id = uid();
  obj.maj = new Date().toISOString();
  cache[store].set(obj.id, obj);
  write(store, 'put', obj);
  aSynchroniser(store, obj.id);
  return obj;
}

export function remove(store, id) {
  cache[store].delete(id);
  write(store, 'delete', id);
  aSynchroniser(store, id);
}

// Écritures venues du serveur : elles ne repartent pas dans la file d'envoi.
export function appliquerDistant(store, obj) {
  if (!cache[store]) return;
  cache[store].set(obj.id, obj);
  write(store, 'put', obj);
}
export function supprimerDistant(store, id) {
  if (!cache[store]) return;
  cache[store].delete(id);
  write(store, 'delete', id);
}
// Premier raccordement d'un poste au serveur : tout son contenu part.
export function toutMarquer() { for (const s of STORES) if (s !== 'sync') for (const id of cache[s].keys()) aSynchroniser(s, id); }
export function retirerDeLaFile(ids) { for (const id of ids) { cache.sync.delete(id); write('sync', 'delete', id); } }

export function clearAll() {
  for (const s of STORES) { cache[s].clear(); write(s, 'clear'); }
}

export function exportAll() {
  return { app: 'manager-pharma', version: DB_VERSION, date: new Date().toISOString(),
    data: Object.fromEntries(STORES.map((s) => [s, all(s)])) };
}

export function importAll(dump) {
  if (!dump || dump.app !== 'manager-pharma' || !dump.data) throw new Error('Fichier de sauvegarde invalide');
  clearAll();
  for (const s of STORES) for (const row of dump.data[s] || []) { cache[s].set(row.id, row); write(s, 'put', row); }
}

// Paramètres de la pharmacie : un seul enregistrement.
export const params = () => get('params', 'main') || {};
export const saveParams = (p) => put('params', { ...p, id: 'main' });

// Réglages propres à ce poste (jamais synchronisés) : adresse du serveur, code du poste…
export function config() { try { return JSON.parse(localStorage.getItem('mp-poste') || '{}'); } catch { return {}; } }
export function saveConfig(c) { try { localStorage.setItem('mp-poste', JSON.stringify(c)); } catch {} }
export const poste = () => config().poste || '';

// Numéros continus (ventes, ordonnancier, commandes), une série par poste :
// calculés depuis les données, deux caisses hors ligne ne tirent jamais le même numéro.
export function nextNumber(store, codePoste = poste()) {
  let max = 0;
  for (const x of cache[store].values()) if ((x.poste || '') === codePoste && x.numero > max) max = x.numero;
  return max + 1;
}
// Affichage d'un numéro avec sa série : « B-12 » ou « 12 » pour le poste principal.
export const numDoc = (x) => (x?.poste ? `${x.poste}-${x.numero}` : String(x?.numero ?? ''));

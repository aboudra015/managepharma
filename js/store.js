// Stockage local hors ligne.
// Toutes les données sont gardées en mémoire (petits volumes pour une officine)
// et recopiées dans IndexedDB à chaque écriture. Si IndexedDB est indisponible,
// l'application marche quand même, mais sans conserver les données.

const DB_NAME = 'manager-pharma';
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

export function put(store, obj) {
  if (!obj.id) obj.id = uid();
  obj.maj = new Date().toISOString();
  cache[store].set(obj.id, obj);
  write(store, 'put', obj);
  if (store !== 'sync' && store !== 'audit') {
    // Journal des modifications à envoyer au serveur de la pharmacie (étape 3).
    const s = { id: uid(), store, ref: obj.id, date: obj.maj };
    cache.sync.set(s.id, s);
    write('sync', 'put', s);
  }
  return obj;
}

export function remove(store, id) {
  cache[store].delete(id);
  write(store, 'delete', id);
}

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

// Compteurs continus (n° de vente, ordonnancier, commandes).
export function nextNumber(key) {
  const p = params();
  const n = (p.compteurs?.[key] || 0) + 1;
  saveParams({ ...p, compteurs: { ...(p.compteurs || {}), [key]: n } });
  return n;
}

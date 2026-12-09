// Cache hors ligne : l'application s'ouvre même sans réseau.
// Changer VERSION à chaque mise à jour pour forcer le rechargement des fichiers.
const VERSION = 'mp-v2';
const FICHIERS = ['./', 'index.html', 'css/app.css', 'manifest.json', 'icon.svg', 'js/app.js', 'js/store.js', 'js/ui.js', 'js/metier.js', 'js/seed.js', 'js/icones.js', 'js/sync.js',
  'js/views/accueil.js', 'js/views/caisse.js', 'js/views/stock.js', 'js/views/ordonnances.js', 'js/views/commandes.js', 'js/views/clients.js', 'js/views/rapports.js', 'js/views/equipe.js', 'js/views/reglages.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
    const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res;
  }).catch(() => caches.match('index.html'))));
});

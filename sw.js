// Cache hors ligne.
// Stratégie : RÉSEAU D'ABORD pour la page (toujours à jour quand il y a du réseau,
// cache seulement en secours hors ligne) + CACHE D'ABORD pour les icônes/manifest.
// Évite les pages blanches « coincées » après une mise à jour.
// Change CACHE ('budget-v4', 'budget-v5', …) à chaque nouvelle version publiée.
const CACHE = 'budget-v4';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  // Promise.allSettled : un asset manquant ne bloque plus l'installation.
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isNav) {
    // Réseau d'abord : on récupère toujours la dernière page si possible.
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true })
          .then(r => r || caches.match('./', { ignoreSearch: true })))
    );
    return;
  }

  // Autres ressources (icônes, manifest) : cache d'abord, mise à jour en arrière-plan.
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then(res => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    })
  );
});

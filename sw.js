// Service Worker: hält die ganze App (Startscreen und alle Bereiche) offline verfügbar.
// Bei jeder Änderung an der App VERSION erhöhen.
const VERSION = 'lifestyle-v2.2.1';
const SHELL = [
  './', 'index.html', 'css/hub.css', 'js/hub.js',
  'config.js', 'js/store.js', 'js/sync.js', 'js/areas.js', 'vendor/supabase-2.119.0.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'werkstatt/', 'werkstatt/index.html', 'werkstatt/app.css', 'werkstatt/app.js',
  'rezepte/', 'rezepte/index.html', 'rezepte/app.css', 'rezepte/app.js',
  'sport/', 'sport/index.html', 'sport/app.css', 'sport/app.js', 'sport/defaults.js',
  'reisen/', 'reisen/index.html', 'reisen/app.css', 'reisen/app.js', 'reisen/countries.geojson',
  'vendor/maplibre-gl-5.24.1.js', 'vendor/maplibre-gl-5.24.1.css'
];
const FONTS = 'werkstatt-fonts';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => (k.startsWith('werkstatt-') || k.startsWith('lifestyle-')) && k !== VERSION && k !== FONTS).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Schriften: einmal laden, danach aus dem Cache
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return; // Supabase-Anfragen nie cachen
  // App-Dateien: zuerst Netz am Browser-Cache vorbei (für Updates), offline aus dem Cache
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
    (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});

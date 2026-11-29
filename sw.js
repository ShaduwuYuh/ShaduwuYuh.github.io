// KSG Studio offline worker: keeps the hub's own files so it opens with no connection.
// It answers only for the hub's own files. Each app under the hub (lyric-prompter/, ...) has its own worker and its own cache,
// so this one never deletes a cache that is not a studio- one.
// Bump VERSION when the file list changes.
const VERSION = 'studio-v3';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'assets/ksg.png', 'assets/eye.png', 'assets/burst.png',
  'assets/fonts/KSG2-Bold.ttf', 'assets/fonts/KSG2-ColorBold.ttf',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'lyric-prompter/icons/icon-192.png', 'sound-board/icons/icon-192.png', 'assets/apps/vision-mixer.png'];   // app icons shown on the hub
const OWN = new Set(FILES.map(f => new URL(f, location).pathname));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('studio-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !OWN.has(u.pathname)) return;   // not ours: the network (or that app's worker) answers
  // cache first (instant, even on bad signal), then refresh in the background so the next open has updates
  e.respondWith(caches.open(VERSION).then(async cache => {
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const hit = await cache.match(key, { ignoreSearch: true });
    const fresh = fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return (await fresh) || hit || new Response('Offline', { status: 503 });  // testing on the Mac: newest first
    if (hit) { e.waitUntil(fresh); return hit; }
    return (await fresh) || new Response('Offline', { status: 503 });
  }));
});

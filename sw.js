// Keeps the app on the device so it opens without internet. Raise the number after changing any file.
const V = 'juicy-2', FILES = ["./", "app.js", "cherry.png", "engine.js", "ffmpeg-core.js", "fluid.js", "fonts/pixelify-sans-latin-400-normal.woff2", "fonts/pixelify-sans-latin-600-normal.woff2", "fonts/pixelify-sans-latin-700-normal.woff2", "fonts/press-start-2p-latin-400-normal.woff2", "fonts/rubik-latin-400-normal.woff2", "fonts/rubik-latin-500-normal.woff2", "fonts/rubik-latin-600-normal.woff2", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "manifest.webmanifest", "pwa.js", "style.css", "worker.js"], BIG = 'juicy-core-0.12.10-b';
addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V && x !== BIG).map((x) => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes('ffmpeg-core.wasm')) return e.respondWith(caches.open(BIG).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r; })));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});

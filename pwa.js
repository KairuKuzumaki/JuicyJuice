if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
// Keep the converter on the device too, reusing the copy that was just loaded.
if ('caches' in window) Engine.warm().then(async () => { const c = await caches.open('juicy-core-0.12.10-b'); const [a, b] = Engine.FILES, H = 17000000; if (!(await c.match(a))) await c.put(a, new Response(Engine.bytes.slice(0, H))); if (!(await c.match(b))) await c.put(b, new Response(Engine.bytes.slice(H))); }).catch(() => {});

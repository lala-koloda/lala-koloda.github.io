// Оболочка хранится в кэше целиком. Книга сюда не попадает: зашифрованный book.bin нужен один раз, открытые данные лежат в IndexedDB.
const CACHE = 'love-cards-shell-3.6.1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'data-check.js', 'version.js', 'share.js', 'people.js', 'unlock.js', 'lein-app.js', 'lein-engine.js', 'lein-check.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  ...['400', '500', '600'].flatMap(w => ['cyrillic', 'latin'].map(s => `fonts/golos-text-${s}-${w}-normal.woff2`))];
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map(u => new Request(u, {cache: 'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => /^(love-cards-shell-|lc-synthetic-spike-)/.test(k) && k !== CACHE);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
  // Открытую пробную страницу 2.3 сразу меняем на новую: её старый HTML с новыми файлами не работает
  if (old.some(k => k.startsWith('lc-synthetic-spike-'))) for (const c of await self.clients.matchAll({type: 'window'})) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    return await c.match(e.request) || (e.request.mode === 'navigate' && await c.match('./')) || fetch(e.request);
  })());
});

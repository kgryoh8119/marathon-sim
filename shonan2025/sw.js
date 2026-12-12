// 2 回目以降の表示を速くするための Service Worker。
// 方針：
// - HTML（入口）はネットワーク優先。公開し直した版が古いまま出ないようにする。
//   オフラインのときだけ、残してある HTML を出す。
// - assets/ のハッシュ付きファイルはキャッシュ優先。名前が変われば別物として取り直すので、
//   古い部品が新しい HTML と混ざることはない。
// - キャッシュが際限なく増えないよう、件数に上限を付けて古いものから消す。
const CACHE = 'marathon-sim-v1';
const MAX_ENTRIES = 48;

self.addEventListener('install', (e) => { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const isAsset = url.pathname.includes('/assets/');
  if (isAsset) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) { await cache.put(e.request, res.clone()); trim(cache); }
      return res;
    })());
  } else if (e.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      } catch {
        const hit = await cache.match(e.request) || await cache.match('index.html');
        if (hit) return hit;
        throw new Error('offline');
      }
    })());
  }
});

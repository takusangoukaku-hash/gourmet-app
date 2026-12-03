// =====================================================
// 筋トレ サービスワーカー（BITEMAP 本体・diet・lab とは別スコープ: /kintore/）
//  - ネットワーク優先（更新を即反映、オフライン時はキャッシュ）
//  - 更新時に消すのは kintore- のキャッシュだけ
// =====================================================
const VERSION = 'v2'; // 3D の体を本物の人体のメッシュに（data/body.bin。Anny から書き出し）
const CACHE = 'kintore-' + VERSION;

// index.html の ?v= と揃える
const SHELL = [
  './', './index.html', './css/style.css?v=2', './js/body.js?v=2', './js/app.js?v=2',
  './data/body.bin?v=2',
  './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('kintore-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match('./index.html')))
  );
});

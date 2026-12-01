// =====================================================
// 百名店チェック サービスワーカー（スコープ: /meimon/）
//  - ネットワーク優先（更新を即反映、オフライン時はキャッシュ）
//  - 同じオリジンの GET のうち、自分のスコープの下だけ扱う
//  - 地図の部品（unpkg）・文字（地理院）・タイル（OpenFreeMap）だけは別のオリジンでも取っておく（v31〜。下の mapKind）
//  - 更新時に消すのは meimon- のキャッシュだけ
// =====================================================
const VERSION = 'v40'; // 一覧の保存先を IndexedDB に（localStorage の上限で取り込めなくなった）
const CACHE = 'meimon-' + VERSION;
// 地図のためのキャッシュ（版が上がっても消さない）
//  meimon-libs : 版を固定した地図の部品（unpkg の maplibre-gl@版）と地図の文字（地理院）。URL ごとに中身が変わらない
//  meimon-tiles: 地図のタイルとその案内（TileJSON）。新しい順に TILE_MAX 件まで
const LIBS = 'meimon-libs', TILES = 'meimon-tiles', TILE_MAX = 600;
const KEEP = [CACHE, LIBS, TILES];

// index.html の ?v= と揃える
const SHELL = [
  './', './index.html', './css/style.css?v=40', './js/mapstyle.js?v=40', './js/app.js?v=40',
  './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('meimon-') && !KEEP.includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const kind = mapKind(url);
  if (kind) { e.respondWith(kind === 'json' ? staleWhileRevalidate(e.request) : cacheFirst(e.request, kind === 'tile' ? TILES : LIBS, kind === 'tile')); return; }
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || caches.match('./index.html')))
  );
});

// ---------- 地図の部品・タイル・文字 ----------
function mapKind(url) {
  if (url.origin === 'https://unpkg.com' && /^\/maplibre-gl@\d+\.\d+\.\d+\//.test(url.pathname)) return 'lib';
  if (url.origin === 'https://maps.gsi.go.jp' && url.pathname.startsWith('/xyz/noto-jp/')) return 'lib';
  if (url.origin === 'https://tiles.openfreemap.org') return /\.pbf$/.test(url.pathname) ? 'tile' : 'json';
  return '';
}
// 中身の分からない応答（opaque）・失敗は取っておかない
const keepable = (res) => res && res.ok && res.type !== 'opaque';
let tilePuts = 0;
async function trimTiles() {
  const c = await caches.open(TILES), keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - TILE_MAX))) await c.delete(k);
}
// 取ってあればそれを返す。無ければ取りに行って取っておく
async function cacheFirst(req, name, trim) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (keepable(res)) {
    c.put(req, res.clone()).then(() => { if (trim && ++tilePuts % 40 === 0) return trimTiles(); }).catch(() => {});
  }
  return res;
}
// タイルの案内（TileJSON）は取ってあるものをすぐ返し、裏で新しいものに取り替える（タイルの置き場が変わるので、取りっぱなしにしない）
async function staleWhileRevalidate(req) {
  const c = await caches.open(TILES);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (keepable(res)) c.put(req, res.clone()).catch(() => {}); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}

// 離線外殼。有網路一律抓最新的（network-first），沒網路才用手機裡的備份。
// 外殼檔案有增減時改 VERSION，舊快取會清掉。
const VERSION = 'v1';
const PREFIX = 'ledger-'; // 同一個網域可能還有別的網站，只清自己的快取
const CACHE = `${PREFIX}${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './admin.html',
  './config.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/admin.js',
  './assets/app.js',
  './assets/art.js',
  './assets/auth-ui.js',
  './assets/backup.js',
  './assets/calc.js',
  './assets/city-view.js',
  './assets/city.js',
  './assets/dom.js',
  './assets/env.js',
  './assets/format.js',
  './assets/health.js',
  './assets/install.js',
  './assets/month.js',
  './assets/record.js',
  './assets/store-demo.js',
  './assets/store.js',
  './assets/style.css',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(SHELL.map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const {request} = event;
  // 只管自己網站的 GET；之後的 Firebase 等跨網域請求完全不經手
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(networkFirst(event));
});

async function networkFirst(event) {
  const {request} = event;
  const key = request.url.split(/[?#]/)[0];
  const cache = await caches.open(CACHE);
  try {
    // no-cache：跟伺服器確認有沒有新版，不直接吃瀏覽器的 HTTP 快取
    const response = await fetch(request, {cache: 'no-cache'});
    if (response.ok) event.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw error;
  }
}

// 離線外殼。有網路抓最新的；沒網路、網路太慢或伺服器出錯才用手機裡的備份。
// 快取只在安裝時整組寫入（版本才會一致），執行中不再逐檔覆蓋。
// ★ 每次部署只要外殼裡任何檔案有變，就要改 VERSION，手機裡的備份才會更新。
//   VERSION 是外殼內容的指紋；忘了改的話 npm test 會失敗，並告訴你新的值。
const VERSION = '5809d30a';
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
  './assets/charts.js',
  './assets/city-view.js',
  './assets/city.js',
  './assets/dom.js',
  './assets/env.js',
  './assets/format.js',
  './assets/health.js',
  './assets/install.js',
  './assets/month.js',
  './assets/music.js',
  './assets/record.js',
  './assets/share.js',
  './assets/store-demo.js',
  './assets/store-firebase.js',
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

const SLOW_MS = 4000;
// 開頁面時已經改用備份的分頁：其餘檔案直接用備份，不用一個個再等，也不會新舊混在一起
const offlinePages = new Set();

// Firebase 程式（正式模式從 CDN 載入）。網址帶版本號、內容不會變，第一次抓到就存起來，沒網路也打得開。
// 要跟 assets/store-firebase.js 的 SDK_URL 一致。只存程式檔，資料庫連線（firestore.googleapis.com）不經手。
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;
  if (request.url.startsWith(SDK)) return event.respondWith(library(request));
  // 只管自己網站的 GET；Firebase 登入、資料庫等其他跨網域請求完全不經手
  if (!request.url.startsWith(self.registration.scope)) return;
  event.respondWith(respond(event));
});

async function library(request) {
  try {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(request.url);
    if (saved) return saved;
    const response = await fetch(request);
    if (response.ok) await cache.put(request.url, response.clone()).catch(() => {});
    return response;
  } catch {
    return fetch(request);
  }
}

async function respond(event) {
  const {request} = event;
  let saved;
  try { // 快取壞掉不能拖累有網路的請求
    const cache = await caches.open(CACHE);
    saved = await cache.match(request.url.split(/[?#]/)[0]);
  } catch {}
  if (saved && offlinePages.has(event.clientId)) return saved;
  // no-cache：跟伺服器確認有沒有新版，不直接吃瀏覽器的 HTTP 快取
  const network = fetch(request, {cache: 'no-cache'});
  if (!saved) return network;
  const slow = new Promise(resolve => setTimeout(resolve, SLOW_MS, saved));
  const fresh = network.then(response => response.status >= 500 ? saved : response, () => saved);
  const response = await Promise.race([fresh, slow]);
  if (response === saved && request.mode === 'navigate') offlinePages.add(event.resultingClientId);
  return response;
}

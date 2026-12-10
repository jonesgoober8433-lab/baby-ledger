// 安裝引導：內建瀏覽器先跳出去，Android 按一下放桌面，iPhone 看圖加入主畫面。
// 每一個畫面都有「先用網頁版」，不擋人。同時註冊 sw.js（離線外殼）。
import {h, phrases, themeButton} from './dom.js';
import {copyText} from './auth-ui.js';
import {inApp, platform, externalUrl} from './env.js';

const SKIP_KEY = 'ledger-skip-install'; // sessionStorage：這次略過，還沒有帳號的人下次再提醒
let skipped = false;
let promptEvent = null; // Android 的安裝提示，只能用一次
let installed = false;
let repaint = () => {};

addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  repaint();
});
addEventListener('appinstalled', () => {
  promptEvent = null;
  installed = true;
  repaint();
});
navigator.serviceWorker?.register(new URL('../sw.js', import.meta.url), {updateViaCache: 'none'})
  .catch(error => console.warn(error));

const ua = navigator.userAgent;
// iPad 預設假裝成 Mac，用觸控點數分辨
const os = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? 'ios' : platform(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const wasSkipped = () => { try { return !!sessionStorage.getItem(SKIP_KEY); } catch { return false; } };

/** 手機、而且不是從桌面圖示打開 */
export const canInstall = () => os !== 'desktop' && !standalone();
export const shouldGuide = () => canInstall() && !skipped && !wasSkipped();

// 帶 openExternalBrowser=1：貼到 LINE 裡點下去會直接用外部瀏覽器開
const pageUrl = () => `${location.origin}${location.pathname}?openExternalBrowser=1`;

function copyBox() {
  const status = h('p', {class: 'msg', role: 'status'});
  const address = h('p', {class: 'quote url', hidden: true}, pageUrl());
  return [
    h('button', {type: 'button', class: 'btn ghost', onclick: async () => {
      const ok = await copyText(pageUrl());
      address.hidden = ok;
      status.className = ok ? 'msg good' : 'msg bad';
      status.textContent = ok ? '已複製網址' : '請長按下面的網址複製';
    }}, '📋 複製連結'),
    status, address];
}

function inAppScreen() {
  const ios = os === 'ios';
  const out = externalUrl(location.href, ua);
  return [
    h('h1', null, '換個瀏覽器打開'),
    h('p', {class: 'lead'}, ...phrases('在這裡', '沒辦法', '放到桌面')),
    out && h('a', {class: 'btn', href: out}, '用瀏覽器開啟'),
    h('p', {class: 'note'}, ...phrases(...(out ? ['沒反應？'] : []), '按下面複製，', ios ? '到 Safari 貼上' : '到 Chrome 貼上')),
    ...copyBox(),
    inApp(ua) !== 'line' && h('p', {class: 'note'}, ...phrases('也可以點右上角「⋯」，', '選「在瀏覽器開啟」')),
  ];
}

function androidScreen() {
  if (installed) {
    return [
      h('h1', null, '裝好了 🎉'),
      h('p', {class: 'lead'}, ...phrases('回手機桌面，', '點「記帳城」', '圖示打開')),
    ];
  }
  return [
    h('h1', null, '放到手機桌面'),
    h('p', {class: 'lead'}, ...phrases('之後點圖示', '就能記帳')),
    promptEvent && h('button', {type: 'button', class: 'btn', onclick: async () => {
      const event = promptEvent;
      if (!event) return;
      promptEvent = null; // 一個提示只能用一次
      try { await event.prompt(); }
      catch (error) { console.warn(error); }
      finally { repaint(); }
    }}, '📲 把 App 放桌面'),
    h('section', {class: 'card'},
      h('p', {class: 'label'}, promptEvent ? '按鈕沒反應的話' : '照這樣做'),
      h('ol', {class: 'steps'},
        h('li', null, '點瀏覽器的選單 ⋮'),
        h('li', null, '點「加到主畫面」'),
        h('li', null, '點「安裝」'))),
  ];
}

// 示意圖：只由常數組成。三個畫面輪流：按分享 → 選加入主畫面 → 桌面出現圖示
const SHARE = '<path d="M-7-2h-4v16h22V-2H7M0 6v-20M-6-8l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
const row = (y, text, extra = '') => `<rect x="22" y="${y}" width="156" height="30" rx="8" class="ios-row"/>`
  + `<text x="34" y="${y + 20}">${text}</text>${extra}`;
const PHONE = `<svg class="ios-demo" viewBox="0 0 200 250" aria-hidden="true" focusable="false">
  <rect x="8" y="4" width="184" height="242" rx="26" class="ios-phone"/>
  <g class="ios-frame f1">
    <rect x="30" y="40" width="140" height="12" rx="6" class="ios-row"/><rect x="30" y="62" width="100" height="12" rx="6" class="ios-row"/>
    <g transform="translate(100 205)" class="ios-accent">${SHARE}</g>
    <circle cx="100" cy="206" r="24" class="ios-ring"/>
    <text x="100" y="140" text-anchor="middle">① 點分享</text>
  </g>
  <g class="ios-frame f2">
    <text x="100" y="52" text-anchor="middle">② 往下找</text>
    <rect x="14" y="80" width="172" height="160" rx="18" class="ios-sheet"/>
    ${row(96, '拷貝')}${row(134, '加入書籤')}${row(172, '加入主畫面', '<path d="M152 179h16v16h-16zM160 183v8M156 187h8" class="ios-plus"/>')}
    <rect x="19" y="169" width="162" height="36" rx="10" class="ios-ring"/>
  </g>
  <g class="ios-frame f3">
    <text x="100" y="52" text-anchor="middle">③ 從桌面打開</text>
    ${[0, 1, 2].map(i => `<rect x="${34 + i * 48}" y="80" width="36" height="36" rx="9" class="ios-row"/>`).join('')}
    <image href="icons/icon-180.png" x="34" y="134" width="36" height="36" clip-path="inset(0 round 9px)"/>
    <text x="52" y="188" text-anchor="middle" class="ios-small">記帳城</text>
    <rect x="28" y="128" width="48" height="48" rx="13" class="ios-ring"/>
  </g>
</svg>`;

function iosScreen(signedIn) {
  const demo = h('div', {class: 'ios-box'});
  demo.innerHTML = PHONE; // 常數字串，沒有任何使用者資料
  const safari = !/CriOS|FxiOS|EdgiOS/.test(ua);
  return [
    h('h1', null, '加到主畫面'),
    h('p', {class: 'lead'}, ...phrases('先加到桌面，', '再從圖示打開', signedIn ? '登入一次' : '註冊或登入')),
    demo,
    h('section', {class: 'card'},
      h('ol', {class: 'steps'},
        h('li', null, ...phrases(safari ? '點下方的分享鈕' : '點網址列的分享鈕')),
        h('li', null, ...phrases('點「加入主畫面」，', '再按「新增」')),
        h('li', null, ...phrases('回桌面點', '「記帳城」圖示'))),
      safari && h('p', {class: 'note'}, ...phrases('找不到分享鈕？', '先點右下角「⋯」'))),
    h('p', {class: 'note'}, ...phrases('桌面版和瀏覽器', '資料是分開的，', signedIn ? '要再登入一次' : '所以先加再註冊')),
  ];
}

/** 把引導畫進 el；done() 在使用者按返回鈕時呼叫。signedIn：從設定頁進來的 */
export function renderInstallGuide(el, {config, done, signedIn = false}) {
  const paint = () => {
    const screen = inApp(ua) ? inAppScreen() : os === 'ios' ? iosScreen(signedIn) : androidScreen();
    el.replaceChildren(h('main', {class: 'page'},
      h('div', {class: 'topline'}, themeButton()),
      ...screen.filter(Boolean),
      h('button', {type: 'button', class: 'btn ghost', 'data-skip': true, onclick: () => {
        skipped = true;
        repaint = () => {};
        try { sessionStorage.setItem(SKIP_KEY, '1'); } catch {}
        done();
      }}, signedIn ? '回設定' : '先用網頁版'),
      h('a', {class: 'link center', href: config.ig, target: '_blank', rel: 'noopener'}, '裝不起來？問 Edward')));
  };
  // 安裝提示可能晚到；畫面已經換掉就不要蓋回來
  const mark = () => el.querySelector('[data-skip]');
  paint();
  let shown = mark();
  repaint = () => {
    if (!shown.isConnected) return;
    paint();
    shown = mark();
  };
  window.scrollTo(0, 0);
}

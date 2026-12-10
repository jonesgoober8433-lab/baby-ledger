// 畫面小工具。所有文字都走文字節點（等同 textContent），不用 innerHTML。
import {OFFLINE_TEXT} from './format.js';

/** h('button', {class:'btn', onclick}, '文字', 子元素…)；null/false 的子元素會略過 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value != null) el.setAttribute(key, value);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}

/** 一句話分成幾段，換行只會換在段落之間（避免孤字） */
export const phrases = (...parts) => parts.map(p => h('span', {class: 'ph'}, p));

export const userLabel = member => member.number ? `${member.number} 用戶` : '新用戶';

/** localStorage 在無痕模式可能丟錯，一律包起來 */
export const local = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
  remove(key) { try { localStorage.removeItem(key); } catch {} },
};

export function themeButton() {
  const isDark = () => (document.documentElement.dataset.theme
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const button = h('button', {type: 'button', class: 'icon-btn'});
  const paint = () => {
    button.textContent = isDark() ? '☀️' : '🌙';
    button.setAttribute('aria-label', isDark() ? '切換成淺色' : '切換成深色');
  };
  button.addEventListener('click', () => {
    const theme = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    local.set('ledger-theme', theme);
    paint();
  });
  paint();
  return button;
}

/**
 * 程式已經開始跑：把 HTML 裡的「載入中…」換成「連線中…」，HTML 的 10 秒看門狗就不會在慢網路誤報。
 * 等太久才給重新整理按鈕。回傳 stop()：第一次畫出真正畫面時呼叫。
 */
export function waiting(root, ms = 20000) {
  const line = h('p', {class: 'note waiting', role: 'status'}, '連線中…');
  root.replaceChildren(line);
  const timer = setTimeout(() => {
    line.textContent = '網路比較慢，還在連線…';
    line.after(h('button', {type: 'button', class: 'btn reload', onclick: () => location.reload()}, '重新整理'));
  }, ms);
  return () => clearTimeout(timer);
}

// ---------- 沒有網路：要網路的按鈕／欄位停用，提醒文字出現；網路回來馬上恢復（已打的字不動） ----------
// 要網路的控制項標 data-online；data-off="1" 是因為別的原因停用（例如送出中），網路回來也不打開。

export const isOnline = () => globalThis.navigator?.onLine !== false;

export function paintOnline(el, online = isOnline()) {
  const off = el.dataset.off === '1';
  el.disabled = 'online' in el.dataset ? off || !online : off;
}

/** 因為別的原因停用／恢復（不會跟網路狀態打架） */
export function setOff(el, off, online = isOnline()) {
  el.dataset.off = off ? '1' : '';
  paintOnline(el, online);
}

/** 標成「沒網路就停用」 */
export function needsOnline(el) {
  el.dataset.online = '';
  paintOnline(el);
  return el;
}

/** 「目前沒有網路…」提醒，有網路時藏起來 */
export function offlineNote() {
  const line = h('p', {class: 'msg bad offline-note', role: 'alert'}, OFFLINE_TEXT);
  line.hidden = isOnline();
  return line;
}

/** 重新套用網路狀態（scope：剛放回畫面的內容，或整份文件） */
export function syncOnline(scope = document) {
  const online = isOnline();
  for (const el of scope.querySelectorAll('[data-online]')) paintOnline(el, online);
  for (const line of scope.querySelectorAll('.offline-note')) line.hidden = online;
}

globalThis.addEventListener?.('online', () => syncOnline());
globalThis.addEventListener?.('offline', () => syncOnline());

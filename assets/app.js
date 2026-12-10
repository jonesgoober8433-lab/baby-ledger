// 外殼：決定現在該顯示哪個畫面，登入後是三個分頁＋右上角財務健檢、設定。
//
// 每個分頁是一個 render(el, {store, member, config})，把內容畫進 el。
import config from '../config.js';
import {createStore} from './store.js';
import {h, phrases, userLabel, local, themeButton, waiting} from './dom.js';
import {renderIntro, renderRegister, renderLogin, renderWaiting, renderDisabled, renderMissing, renderOffline,
  renderLock, hasLock, setLock, clearLock, pinInput, pinDigits} from './auth-ui.js';
import {renderRecord, toast} from './record.js';
import {renderMonth} from './month.js';
import {renderCity} from './city-view.js';
import {renderHealth} from './health.js';
import {canInstall, shouldGuide, renderInstallGuide} from './install.js';

const VIEWS = {
  record: renderRecord,
  month: renderMonth,
  city: showCity,
  health: (el, {store, member}) => renderHealth(el, store, member.uid),
  settings: renderSettings,
};
const TABS = [['record', '✏️', '記一筆'], ['month', '📒', '本月'], ['city', '🏡', '我的城市']];

const root = document.getElementById('app');
const HAS_ACCOUNT = 'ledger-has-account';
let store, member = null;
let tab = 'record';
let unlocked = null; // 這次開啟已經解鎖的 uid
let counted = null;  // 這次開啟已經記過「開啟次數」的 uid

async function logout() {
  clearLock();
  tab = 'record';
  await store.logout();
}

function showGuest(screen) {
  const go = showGuest;
  const render = {intro: renderIntro, register: renderRegister, login: renderLogin}[screen];
  render(root, {store, config, go});
}

function show() {
  if (!member) {
    unlocked = counted = null;
    if (local.get(HAS_ACCOUNT)) return showGuest('login');
    if (shouldGuide()) return renderInstallGuide(root, {config, done: show});
    return showGuest('intro');
  }
  local.set(HAS_ACCOUNT, '1');
  const {uid} = member;
  if (unlocked !== uid && hasLock(uid)) {
    return renderLock(root, {uid, logout, unlock: () => { unlocked = uid; show(); }});
  }
  unlocked = uid;
  if (counted !== uid) {
    counted = uid;
    store.touchUsage(uid, {open: true}).catch(error => console.warn(error));
  }
  if (member.status === 'missing') return renderMissing(root, {store, config, logout});
  if (member.status === 'offline' || member.status === 'denied') {
    return renderOffline(root, {logout, denied: member.status === 'denied'});
  }
  if (member.status === 'disabled') return renderDisabled(root, {config, logout});
  if (member.status !== 'approved') return renderWaiting(root, {config, member, logout});
  showShell();
}

function showShell() {
  const view = h('main', {class: 'page', id: 'view'});
  const headerButton = (id, text) => h('button', {type: 'button', class: 'icon-btn', 'data-tab': id, onclick: () => open(id)}, text);
  const tabButton = ([id, icon, text]) => h('button', {type: 'button', 'data-tab': id, onclick: () => open(id)},
    h('span', {class: 'tab-icon', 'aria-hidden': 'true'}, icon), h('span', null, text));
  const header = h('header', {class: 'top'},
    h('span', {class: 'badge'}, userLabel(member)),
    h('div', {class: 'tools'}, themeButton(), headerButton('health', '健檢'), headerButton('settings', '設定')));
  const nav = h('nav', {class: 'tabs'}, TABS.map(tabButton));

  function open(id) {
    tab = id;
    for (const button of [...header.querySelectorAll('[data-tab]'), ...nav.children]) {
      if (button.dataset.tab === id) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const el = h('div');
    view.replaceChildren(el);
    VIEWS[id](el, {store, member, config});
    window.scrollTo(0, 0);
  }

  root.replaceChildren(header, view, nav);
  open(tab);
}

async function showCity(el, {store, member}) {
  el.replaceChildren(h('h1', null, '我的城市'), h('p', {class: 'note'}, '讀取中…'));
  try {
    renderCity(el, (await store.getMaterialDays(member.uid)).length);
  } catch (error) {
    el.replaceChildren(h('h1', null, '我的城市'), h('p', {class: 'msg bad'}, error.message));
  }
}

function renderSettings(el, {member}) {
  const install = () => renderInstallGuide(root, {config, done: showShell, signedIn: true});
  const locked = hasLock(member.uid);
  const first = pinInput('pin1'), second = pinInput('pin2');
  for (const input of [first, second]) input.addEventListener('input', () => { input.value = pinDigits(input.value); });
  const line = h('p', {class: 'msg', role: 'alert'});
  const redraw = () => renderSettings(el, {member});

  const form = h('form', {class: 'card', onsubmit: async event => {
    event.preventDefault();
    const fail = text => { line.className = 'msg bad'; line.textContent = text; };
    if (first.value.length !== 4) return fail('請輸入 4 個數字');
    if (first.value !== second.value) return fail('兩次不一樣');
    if (!await setLock(member.uid, first.value)) return fail('這個瀏覽器無法儲存');
    unlocked = member.uid;
    redraw();
  }},
    h('h2', null, '開啟密碼鎖'),
    h('p', {class: 'note'}, ...phrases(locked ? '已開啟。' : '可以不設。', '打開時要輸入，', '防旁人偷看')),
    h('label', {for: 'pin1'}, locked ? '新的 4 位數' : '4 位數'), first,
    h('label', {for: 'pin2'}, '再輸入一次'), second,
    h('button', {class: 'btn'}, locked ? '換密碼' : '開啟密碼鎖'),
    locked && h('button', {type: 'button', class: 'link', onclick: () => { clearLock(); redraw(); }}, '關閉密碼鎖'),
    line);

  el.replaceChildren(...[
    h('h1', null, '設定'),
    form,
    canInstall() && h('button', {type: 'button', class: 'btn', onclick: install}, '📲 加到手機桌面'),
    h('button', {type: 'button', class: 'btn ghost', onclick: logout}, '登出'),
  ].filter(Boolean));
}

const stopWaiting = waiting(root);
try {
  document.title = config.appName;
  store = await createStore(config);
  store.onWriteError(toast);
  store.onAuth(next => { stopWaiting(); member = next; show(); });
} catch (error) {
  console.error(error);
  stopWaiting();
  root.replaceChildren(h('p', {class: 'loading'}, /[\u4e00-\u9fff]/.test(error?.message) ? error.message : '打不開，請重新整理或換瀏覽器'),
    h('button', {id: 'reload', type: 'button', class: 'btn reload', onclick: () => location.reload()}, '重新整理'));
}

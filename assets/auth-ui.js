// 登入前的畫面（開通說明、註冊、登入）、等候開通、停用，以及 4 位數開啟鎖。
import {h, phrases, local, themeButton, userLabel, syncOnline} from './dom.js';

const CONSENT = ['我知道 Edward 看得到', '我在這裡填的所有內容，', '用於財務分析；', '我可以請他', '刪除我的資料。'];

// ---------- 4 位數開啟鎖：只存在這支手機，防旁人偷看，不是加密 ----------
const LOCK_KEY = 'ledger-lock';

async function pinHash(uid, pin) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ledger-lock:${uid}:${pin}`));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
const readLock = () => { try { return JSON.parse(local.get(LOCK_KEY)); } catch { return null; } };

export const hasLock = uid => readLock()?.uid === uid;
export const clearLock = () => local.remove(LOCK_KEY);
export const setLock = async (uid, pin) => local.set(LOCK_KEY, JSON.stringify({uid, hash: await pinHash(uid, pin)}));
const checkLock = async (uid, pin) => readLock()?.hash === await pinHash(uid, pin);

// 開著的網頁切到背景（換 App、手機螢幕關掉）超過 1 分鐘再回來，要重新輸入密碼。
// 只切走一下不鎖，打到一半的表單才不會被打斷。
export const RELOCK_MS = 60 * 1000;

/** doc／win：測試可以換成假的；relock() 在「離開超過 ms 後回來」時呼叫 */
export function watchAway(doc, relock, {ms = RELOCK_MS, now = () => Date.now(), win = globalThis} = {}) {
  let leftAt = null;
  const leave = () => { leftAt ??= now(); };
  const back = () => {
    if (leftAt === null || doc.hidden) return;
    const away = now() - leftAt;
    leftAt = null;
    if (away > ms) relock();
  };
  doc.addEventListener('visibilitychange', () => (doc.hidden ? leave : back)());
  win.addEventListener?.('pagehide', leave);
  win.addEventListener?.('pageshow', back);
}

/** 收掉浮在最上層的東西（圖表視窗、蓋章慶祝、短訊息），鎖畫面才蓋得住 */
export function closeOverlays() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  for (const el of document.querySelectorAll('.party, .toast')) el.remove();
}

/** 把目前畫面先收起來；回傳的函式把它原樣放回（打到一半的內容還在） */
export function park(root) {
  const nodes = [...root.childNodes], y = window.scrollY;
  return () => {
    root.replaceChildren(...nodes);
    syncOnline(root); // 鎖著的時候網路可能斷了或回來了
    window.scrollTo(0, y);
  };
}

/** 手機打出的全形數字轉半形，只留數字 */
export const pinDigits = value => value.normalize('NFKC').replace(/\D/g, '').slice(0, 4);
export const pinInput = id => h('input', {id, class: 'pin', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', placeholder: '請輸入'});

// ---------- 註冊表單的檢查（可在 node 測） ----------
const TYPOS = {gmial: 'gmail', gamil: 'gmail', yaho: 'yahoo', hotmial: 'hotmail'};

/** Email 網域像打錯字時回傳建議的寫法，否則 null。只是提醒，照樣可以送出 */
export function emailFix(email) {
  const m = String(email).trim().toLowerCase().match(/^([^@\s]+)@([^@.\s]+)(\.[^@\s]+)$/);
  return m && Object.hasOwn(TYPOS, m[2]) ? `${m[1]}@${TYPOS[m[2]]}${m[3]}` : null;
}

export const passwordProblem = (first, second) => first === second ? '' : '兩次密碼不一樣';

// ---------- 共用 ----------
function page(root, ...children) {
  root.replaceChildren(h('main', {class: 'page'},
    h('div', {class: 'topline'}, themeButton()),
    ...children));
  window.scrollTo(0, 0);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  // LINE／IG 內建瀏覽器常常沒有 clipboard，用舊方法再試一次
  const area = h('textarea', {class: 'offscreen', readonly: true});
  area.value = text;
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length); // iOS 的 select() 不一定選得到全部
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  area.remove();
  return ok;
}

/** IG 連結＋一鍵複製訊息 */
function askBox(config) {
  const status = h('p', {class: 'msg', role: 'status'});
  return h('section', {class: 'card'},
    h('p', {class: 'label'}, '傳給 Edward 的訊息'),
    h('p', {class: 'quote'}, ...phrases(...config.askText.split(/(?<=，)/))),
    h('button', {type: 'button', class: 'btn', onclick: async () => {
      const ok = await copyText(config.askText);
      status.className = ok ? 'msg good' : 'msg bad';
      status.textContent = ok ? '已複製，到 IG 貼上' : '請長按上面的字複製';
    }}, '📋 一鍵複製訊息'),
    status,
    h('a', {class: 'btn ghost', href: config.ig, target: '_blank', rel: 'noopener'}, '打開 Edward 的 IG'));
}

function field(id, label, props) {
  const input = h('input', {id, required: true, ...props});
  return {input, nodes: [h('label', {for: id}, label), input]};
}

function passwordField(autocomplete, id = 'password', label = '密碼（至少 6 個字）') {
  const input = h('input', {id, type: 'password', required: true, minlength: '6', autocomplete});
  const eye = h('button', {type: 'button', class: 'eye', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.textContent = show ? '隱藏' : '顯示';
  }}, '顯示');
  return {input, nodes: [h('label', {for: id}, label), h('div', {class: 'pwbox'}, input, eye)]};
}

const messageLine = () => h('p', {class: 'msg', role: 'alert'});
const say = (line, text, kind = 'bad') => { line.className = `msg ${kind}`; line.textContent = text; };

/** 送出中把按鈕停用，連點兩下只會送一次 */
function submitting(button, line, task) {
  return async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    say(line, '處理中…', '');
    try { await task(); }
    catch (error) { say(line, error.message); button.disabled = false; }
  };
}

const demoNote = store => store.mode === 'demo' &&
  h('p', {class: 'note'}, ...phrases('示範模式：', '資料只存在', '這個瀏覽器'));

// ---------- 畫面 ----------
export function renderIntro(root, {config, go}) {
  page(root,
    h('h1', null, config.appName),
    h('p', {class: 'lead'}, ...phrases('10 秒記一筆，', '慢慢蓋出', '你的城市')),
    h('ol', {class: 'steps'},
      h('li', null, '複製下面的訊息'),
      h('li', null, '到 IG 傳給 Edward'),
      h('li', null, '註冊，等他開通')),
    askBox(config),
    h('button', {type: 'button', class: 'btn', onclick: () => go('register')}, '下一步：註冊'),
    h('button', {type: 'button', class: 'link', onclick: () => go('login')}, '我有帳號，登入'));
}

export function renderRegister(root, {store, go}) {
  const name = field('name', '姓名', {autocomplete: 'name', maxlength: '40'});
  const email = field('email', 'Email', {type: 'email', autocomplete: 'username'});
  const hint = h('p', {class: 'msg bad', role: 'status'});
  email.input.addEventListener('input', () => {
    const fix = emailFix(email.input.value);
    hint.replaceChildren(...fix ? phrases('Email 是不是打錯了？', `應該是 ${fix}`) : []);
  });
  const password = passwordField('new-password');
  const again = passwordField('new-password', 'password2', '再輸入一次密碼');
  const agree = h('input', {type: 'checkbox', id: 'agree'});
  const button = h('button', {class: 'btn', disabled: true}, '註冊');
  const line = messageLine();
  agree.addEventListener('change', () => { button.disabled = !agree.checked; });

  const form = h('form', {class: 'card', onsubmit: submitting(button, line, async () => {
    if (!agree.checked) throw new Error('請先勾選同意');
    const problem = passwordProblem(password.input.value, again.input.value);
    if (problem) throw new Error(problem);
    await store.register({name: name.input.value, email: email.input.value, password: password.input.value});
  })},
    ...name.nodes, ...email.nodes, hint, ...password.nodes, ...again.nodes,
    h('label', {class: 'agree', for: 'agree'}, agree, h('span', null, ...phrases(...CONSENT))),
    button, line);

  page(root,
    h('h1', null, '註冊'),
    form,
    demoNote(store),
    h('button', {type: 'button', class: 'link', onclick: () => go('intro')}, '回開通說明'),
    h('button', {type: 'button', class: 'link', onclick: () => go('login')}, '我有帳號，登入'));
}

export function renderLogin(root, {store, go}) {
  const email = field('email', 'Email', {type: 'email', autocomplete: 'username'});
  const password = passwordField('current-password');
  const button = h('button', {class: 'btn'}, '登入');
  const line = messageLine();
  const forgot = h('button', {type: 'button', class: 'link', onclick: async () => {
    if (!email.input.value.trim()) return say(line, '先填 Email 再按一次');
    try {
      await store.resetPassword(email.input.value.trim());
      say(line, '重設密碼信寄出了', 'good');
    } catch (error) { say(line, error.message); }
  }}, '忘記密碼？');

  page(root,
    h('h1', null, '登入'),
    h('form', {class: 'card', onsubmit: submitting(button, line, async () => {
      await store.login(email.input.value, password.input.value);
    })}, ...email.nodes, ...password.nodes, button, line, forgot),
    demoNote(store),
    h('button', {type: 'button', class: 'link', onclick: () => go('intro')}, '還沒有帳號？看開通說明'));
}

export function renderWaiting(root, {config, member, logout}) {
  page(root,
    h('p', {class: 'badge'}, userLabel(member)),
    h('h1', null, '等候開通'),
    h('p', {class: 'lead'}, ...phrases('Edward 開通後', '就能開始記帳')),
    askBox(config),
    h('button', {type: 'button', class: 'btn', onclick: () => location.reload()}, '重新整理看看'),
    h('button', {type: 'button', class: 'link', onclick: logout}, '登出'));
}

export function renderDisabled(root, {config, logout}) {
  page(root,
    h('h1', null, '帳號已停用'),
    h('p', {class: 'lead'}, ...phrases('想繼續使用，', '請傳訊息給 Edward')),
    h('a', {class: 'btn', href: config.ig, target: '_blank', rel: 'noopener'}, '打開 Edward 的 IG'),
    h('button', {type: 'button', class: 'link', onclick: logout}, '登出'));
}

/** 有登入帳號、但會員資料不見了（被刪掉，或註冊時沒寫完）：可以重新送出申請 */
export function renderMissing(root, {store, config, logout}) {
  const name = field('name', '姓名', {autocomplete: 'name', maxlength: '40'});
  const button = h('button', {class: 'btn'}, '重新送出申請');
  const line = messageLine();
  page(root,
    h('h1', null, '找不到會員資料'),
    h('p', {class: 'lead'}, ...phrases('你的登入帳號還在，', '但會員資料不見了。', '重新送出申請後，', '請 Edward 再開通一次')),
    h('form', {class: 'card', onsubmit: submitting(button, line, async () => {
      await store.reapply({name: name.input.value});
    })}, ...name.nodes, button, line),
    askBox(config),
    h('button', {type: 'button', class: 'link', onclick: logout}, '登出'));
}

/** 連不上網路、這台裝置也還沒有資料；denied：讀會員資料被擋（不是網路問題） */
export function renderOffline(root, {logout, denied = false}) {
  page(root,
    h('h1', null, denied ? '讀不到會員資料' : '連不上網路'),
    h('p', {class: 'lead'}, ...(denied
      ? phrases('系統擋住了讀取，', '請傳訊息給 Edward')
      : phrases('連上網路後', '會自動繼續'))),
    h('button', {type: 'button', class: 'btn', onclick: () => location.reload()}, '重新整理'),
    h('button', {type: 'button', class: 'link', onclick: logout}, '登出'));
}

export function renderLock(root, {uid, unlock, logout}) {
  const input = pinInput('pin');
  const line = messageLine();
  input.addEventListener('input', async () => {
    input.value = pinDigits(input.value);
    if (input.value.length < 4) return;
    if (await checkLock(uid, input.value)) return unlock();
    input.value = '';
    say(line, '密碼不對，再試一次');
  });
  page(root,
    h('h1', null, '輸入開啟密碼'),
    h('form', {class: 'card', onsubmit: e => e.preventDefault()},
      h('label', {for: 'pin'}, '4 位數'), input, line),
    h('button', {type: 'button', class: 'link', onclick: logout}, '忘記了？登出重新登入'));
  input.focus();
}

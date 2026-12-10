// 後台（admin.html）：開通、會員與使用狀況、單一客戶唯讀檢視、備份、刪除資料。
// 客戶打的字（姓名、備註、品項）一律走 h() 的文字節點；後台絕不寫客戶的帳。
import config from '../config.js';
import {createStore} from './store.js';
import {h, phrases, themeButton, waiting} from './dom.js';
import {renderLogin, renderLock, hasLock, clearLock, watchAway, closeOverlays, park} from './auth-ui.js';
import {renderHealth} from './health.js';
import {monthSummary, anyoneCrossedMonth, EXPENSE_CATEGORIES, INCOME_CATEGORIES, SAVING_CATEGORY} from './calc.js';
import {cityState, taipeiDate, PARTS} from './city.js';
import {money} from './format.js';
import {toast, splitCategory} from './record.js';
import {buildBackup, numberHint, parseNumber, exportLabel, backupDays, byTime} from './backup.js';

const STATUS = {pending: '待開通', approved: '使用中', disabled: '已停用'};
const REMIND_AFTER_DAYS = 30;

const root = document.getElementById('app');
let store, me = null;
let unlocked = null;
let parked = null;  // 重新上鎖時收起來的畫面 {uid, restore}
let latest = 0;    // 只畫最後一次讀到的資料
let deleted = [];   // 剛刪掉的人：提醒要一直留著，直到按「處理好了」
const fileUrls = []; // 下載用的暫時網址，登出時收回

const day = ms => ms ? taipeiDate(ms) : '—';
const button = (label, onclick, kind = '') => h('button', {type: 'button', class: `btn ${kind}`, onclick}, label);

/** 按下去先停用，做完或失敗再放開；失敗把原因顯示出來 */
const action = (label, task, kind) => button(label, async event => {
  const el = event.currentTarget;
  el.disabled = true;
  try { await task(); }
  catch (error) { toast(error.message); }
  el.disabled = false;
}, kind);

function page(className, ...children) {
  root.replaceChildren(h('main', {class: `page admin ${className}`}, ...children));
}

// 先登出成功才清密碼鎖
async function logout() {
  history.replaceState(null, '', location.pathname);
  await store.logout();
  clearLock();
}

function showLock(uid) {
  renderLock(root, {uid, logout, unlock: () => {
    unlocked = uid;
    const kept = parked;
    parked = null;
    if (kept?.uid === uid) kept.restore();
    else show();
  }});
}

/** 切到背景超過 1 分鐘再回來：蓋上密碼鎖（圖表視窗一起收掉），解鎖後回到原本的畫面 */
function relock() {
  if (!me?.isAdmin || unlocked !== me.uid || !hasLock(me.uid)) return;
  closeOverlays();
  unlocked = null;
  latest++; // 還在讀的名單回來也不要畫出來
  parked = {uid: me.uid, restore: park(root)};
  showLock(me.uid);
}

const topBar = () => h('div', {class: 'admin-top'},
  themeButton(),
  h('button', {type: 'button', class: 'icon-btn', onclick: () => show()}, '重新整理'),
  h('button', {type: 'button', class: 'icon-btn', onclick: logout}, '登出'));

// ---------- 下載 ----------

function saveFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  fileUrls.push(url);
  const link = h('a', {href: url, download: name}, `再下載一次 ${name.split('.').pop().toUpperCase()}`);
  document.body.append(link);
  link.click();
  link.remove();
  link.className = 'link';
  return link; // 瀏覽器擋掉第二個檔案時，畫面上還能手動點
}

/** 一次下載 JSON＋CSV；links 是放備用連結的地方 */
async function download(uids, name, links) {
  const {json, csv} = await buildBackup(store, uids);
  const base = `baby-ledger-${name}-${taipeiDate(Date.now())}`;
  links.replaceChildren(
    h('p', {class: 'note'}, ...phrases('下載了兩個檔案，', '請放到 iCloud', '「AI分身私密資料」')),
    saveFile(`${base}.json`, json, 'application/json'),
    saveFile(`${base}.csv`, csv, 'text/csv;charset=utf-8'));
}

function downloadBox(label, uids, name, kind) {
  const links = h('div', {class: 'stack'});
  return [action(label, () => download(uids, name, links), kind), links];
}

/**
 * 全部備份。按下載不代表檔案真的存好（瀏覽器可能擋、使用者可能取消），
 * 所以要本人按「存好了」才記時間，記的是開始讀資料的那一刻。
 */
function backupAll(status) {
  const links = h('div', {class: 'stack'});
  return [action('下載全部（JSON＋CSV）', async () => {
    const startedAt = Date.now();
    const members = await store.listMembers(); // 不用畫面上的舊名單
    await download(members.map(m => m.uid), '全部', links);
    const confirm = action('兩個檔我都存好了', async () => {
      await store.setBackupAt(startedAt);
      confirm.remove();
      status.className = 'msg good';
      status.textContent = '備份時間記好了';
      status.parentElement.classList.remove('alert');
    });
    links.append(confirm);
  }), links];
}

// ---------- 名單 ----------

const cityText = count => {
  const {village, villageSize, housesDone, partsDone} = cityState(count);
  return `${village > 1 ? `第 ${village} 村 ` : ''}${housesDone}／${villageSize} 間＋${partsDone}／${PARTS.length}`;
};

function pendingCard(m) {
  const set = status => async () => {
    await store.setMember(m.uid, {status});
    toast(status === 'approved' ? '已開通' : '已拒絕');
    await show();
  };
  return h('section', {class: 'card'},
    h('h2', null, m.name),
    h('p', {class: 'who'}, m.email),
    h('p', {class: 'note'}, `申請日 ${day(m.createdAt)}・${exportLabel(m)}`),
    h('div', {class: 'row'}, action('核准', set('approved')), action('拒絕', set('disabled'), 'ghost')));
}

function numberForm(m, members) {
  const input = h('input', {id: `number-${m.uid}`, inputmode: 'numeric', autocomplete: 'off', maxlength: '6', placeholder: '還沒填'});
  input.value = m.number ?? '';
  const line = h('p', {class: 'msg bad', role: 'alert'});
  return h('form', {class: 'stack', onsubmit: async event => {
    event.preventDefault();
    line.textContent = '';
    try {
      const number = parseNumber(input.value);
      if (number && members.some(o => o.uid !== m.uid && o.number === number)) {
        throw new Error(`${number} 已經給別人了`);
      }
      await store.setMember(m.uid, {number});
      toast('編號存好了');
      await show();
    } catch (error) { line.textContent = error.message; }
  }},
    h('label', {for: `number-${m.uid}`}, '編號（以 Notion 為準）'),
    h('div', {class: 'number-row'}, input, h('button', {class: 'btn'}, '儲存')),
    !m.number && h('p', {class: 'note'}, numberHint(members)),
    line);
}

function deleteControl(m) {
  const panel = h('div', {class: 'confirm', hidden: true},
    h('p', null, `要刪除 ${exportLabel(m)}（${m.name}）的記帳資料與會員資料嗎？刪了救不回來。`),
    h('p', null, '以下三項不會自動處理，要自己手動做：'),
    manualList(m),
    h('p', null, ...phrases('刪除前請先', '抄下 Email：', m.email)),
    action('確定刪除，救不回來', async () => {
      await store.deleteClientData(m.uid);
      deleted.push(m);
      await show();
      window.scrollTo(0, 0);
    }, 'danger'),
    button('取消', () => { panel.hidden = true; }, 'ghost'));
  return [button('刪除資料', () => { panel.hidden = !panel.hidden; }, 'danger'), panel];
}

const manualList = m => h('ul', null,
  h('li', null, `Firebase 主控台的登入帳號（Auth）：${m.email}`),
  h('li', null, '已經下載的備份檔（iCloud「AI分身私密資料」）'),
  h('li', null, 'Notion「人脈管理」那一筆'));

function memberCard(m, {usage, builds}, members) {
  const stat = (label, value) => [h('dt', null, label), h('dd', null, value)];
  const toggle = m.status === 'disabled'
    ? action('恢復使用', async () => { await store.setMember(m.uid, {status: 'approved'}); await show(); }, 'ghost')
    : action('停用', async () => { await store.setMember(m.uid, {status: 'disabled'}); await show(); }, 'ghost');
  return h('section', {class: 'card'},
    h('h2', null, `${exportLabel(m)}・${STATUS[m.status] ?? m.status}`),
    h('p', {class: 'who'}, m.name),
    h('p', {class: 'who note'}, m.email),
    h('dl', {class: 'stats'},
      stat('使用天數', `${usage.days.length} 天`),
      stat('開啟次數', `${usage.opens} 次`),
      stat('記帳筆數', `${usage.entries} 筆`),
      stat('最後使用', day(usage.lastAt)),
      stat('城市進度', cityText(builds))),
    button('看他的內容', () => { location.hash = m.uid; }),
    numberForm(m, members),
    h('div', {class: 'row'}, toggle, action('寄重設密碼信', async () => {
      await store.resetPassword(m.email);
      toast('重設密碼信寄出了');
    }, 'ghost')),
    downloadBox('下載他的備份', [m.uid], exportLabel(m), 'ghost'),
    deleteControl(m));
}

function backupCard(members, backupAt) {
  const days = backupDays(backupAt);
  const overdue = members.length > 0 && (days === null || days > REMIND_AFTER_DAYS);
  const status = h('p', {class: overdue ? 'msg bad' : 'note', role: overdue ? 'alert' : null},
    days === null ? '還沒備份過全部資料' : overdue ? `已經 ${days} 天沒備份了` : `上次全部備份：${day(backupAt)}`);
  return h('section', {class: overdue ? 'card alert' : 'card'},
    h('h2', null, '備份'),
    status,
    members.length ? backupAll(status) : h('p', {class: 'note'}, '還沒有會員'));
}

const deletedCards = () => deleted.map(m => {
  const card = h('section', {class: 'card alert'},
    h('h2', null, `${exportLabel(m)} 的資料刪掉了`),
    h('p', null, '還要手動處理：'),
    manualList(m),
    button('處理好了', () => { deleted = deleted.filter(x => x !== m); card.remove(); }, 'ghost'));
  return card;
});

async function listView(ticket) {
  const [members, backupAt] = await Promise.all([store.listMembers(), store.getBackupAt()]);
  const stats = new Map(await Promise.all(members.map(async m => {
    const [usage, days] = await Promise.all([store.getUsage(m.uid), store.getMaterialDays(m.uid)]);
    return [m.uid, {usage, builds: days.length}];
  })));
  if (ticket !== latest) return;

  const pending = members.filter(m => m.status === 'pending');
  const others = members.filter(m => m.status !== 'pending')
    .sort((a, b) => exportLabel(a).localeCompare(exportLabel(b)));
  const reminder = h('div');
  page('',
    topBar(),
    h('h1', null, `${config.appName} 後台`),
    store.mode === 'demo' && h('p', {class: 'note'}, ...phrases('示範模式：', '只看得到', '這個瀏覽器裡的資料')),
    ...deletedCards(),
    reminder,
    backupCard(members, backupAt),
    h('h2', null, `待開通（${pending.length}）`),
    pending.length ? h('div', {class: 'cards'}, pending.map(pendingCard)) : h('p', {class: 'note'}, '目前沒有人在等'),
    h('h2', null, `會員與使用狀況（${others.length}）`),
    others.length ? h('div', {class: 'cards'}, others.map(m => memberCard(m, stats.get(m.uid), members)))
      : h('p', {class: 'note'}, '還沒有會員'));
  // 名單先畫出來再算；算失敗只是沒有提醒
  anyoneCrossedMonth(store, members).then(crossed => {
    if (crossed) reminder.append(h('section', {class: 'card', role: 'status'},
      h('p', {class: 'center-text'}, ...phrases('第一位客戶', '已用到跨月，', '可以請小Edward\u00a0加「本月小結」', '功能了'))));
  }).catch(error => console.warn(error));
}

// ---------- 單一客戶（唯讀） ----------

function monthSection(months, finance) {
  const el = h('div', {class: 'stack'});
  const keys = Object.keys(months).sort();
  const draw = ym => {
    // 缺日期的紀錄不能讓整頁壞掉：不算進合計，明細照樣列出
    const list = (months[ym] ?? []).map(e => ({...e, date: String(e.date ?? '')}));
    const s = monthSummary(list, finance, ym);
    const total = (label, value) => h('div', {class: 'total'},
      h('span', {class: 'field-label'}, label), h('strong', null, money(value)));
    const category = (name, value) => h('li', null, h('span', null, name), h('span', {class: 'num'}, money(value)));
    const spent = [...EXPENSE_CATEGORIES.map(c => category(c, s.byCategory[c])), category(SAVING_CATEGORY, s.saving)];
    const row = e => {
      const [icon, name] = splitCategory(String(e.category));
      const detail = [e.date, e.type, e.method].filter(Boolean).join('・');
      return h('li', {class: 'entry'},
        h('span', {class: 'cat-icon', 'aria-hidden': 'true'}, icon),
        h('span', {class: 'entry-text'}, h('span', null, name ?? ''),
          h('small', null, e.note ? `${detail}\n${e.note}` : detail)),
        h('span', {class: e.kind === 'income' ? 'num in' : 'num'}, `${e.kind === 'income' ? '+' : ''}${money(e.amount)}`));
    };
    const entries = list.sort((a, b) => byTime(b, a));
    const select = h('select', {id: 'month', onchange: event => draw(event.target.value)},
      [...keys].reverse().map(k => h('option', {value: k}, `${k.slice(0, 4)} 年 ${Number(k.slice(5))} 月`)));
    select.value = ym;
    el.replaceChildren(
      h('label', {for: 'month'}, '月份'), select,
      h('div', {class: 'totals'}, total('收入', s.incomeTotal), total('支出', s.expenseTotal),
        total('儲蓄投資', s.saving), total('結餘', s.balance)),
      h('section', {class: 'card'}, h('h2', null, '支出類別'),
        h('ul', {class: 'cat-list'}, spent),
        h('p', {class: 'note'}, '有記帳的月份已含固定支出')),
      h('section', {class: 'card'}, h('h2', null, '收入類別'),
        h('ul', {class: 'cat-list'}, INCOME_CATEGORIES.map(c => category(c, s.incomeByCategory[c])))),
      h('section', {class: 'card'}, h('h2', null, `明細（${entries.length} 筆）`),
        h('ul', {class: 'entries'}, entries.map(row))));
  };
  if (keys.length) draw(keys.at(-1));
  else el.append(h('p', {class: 'note'}, '還沒有任何記帳紀錄'));
  return el;
}

async function detailView(ticket, uid) {
  const members = await store.listMembers();
  const member = members.find(m => m.uid === uid);
  if (!member) {
    history.replaceState(null, '', location.pathname);
    return listView(ticket);
  }
  const [months, finance] = await Promise.all([store.listMonths(uid), store.getFinance(uid)]);
  if (ticket !== latest) return;

  const health = h('div', {id: 'detail-health'});
  page('narrow',
    topBar(),
    button('‹ 回名單', () => { location.hash = ''; }, 'ghost'),
    h('h1', null, `${exportLabel(member)} 的內容`),
    h('p', {class: 'who note'}, `${member.name}・只能看，不能改`),
    ...downloadBox('下載他的備份', [uid], exportLabel(member), 'ghost'),
    monthSection(months, finance),
    health);
  window.scrollTo(0, 0);
  await renderHealth(health, store, uid, {readOnly: true});
}

// ---------- 進入點 ----------

async function show() {
  const ticket = ++latest;
  if (!me) {
    unlocked = parked = null;
    deleted = [];
    fileUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
    return renderLogin(root, {store, go: () => location.assign('./index.html')});
  }
  if (!me.isAdmin) return page('narrow', h('p', {class: 'loading'}, '沒有權限'), button('登出', logout, 'ghost'));
  const {uid} = me;
  if (unlocked !== uid && hasLock(uid)) return showLock(uid);
  unlocked = uid;
  try {
    const target = location.hash.slice(1);
    await (target ? detailView(ticket, target) : listView(ticket));
  } catch (error) {
    console.error(error);
    if (ticket === latest) page('', topBar(), h('p', {class: 'msg bad'}, error.message));
  }
}

// 模組一開始跑就換掉「載入中…」，雲端名單讀得慢也不會被 HTML 的看門狗誤報
const stopWaiting = waiting(root);
try {
  store = await createStore(config);
  store.onWriteError(toast);
  addEventListener('hashchange', () => { parked = null; show(); });
  store.onAuth(next => { stopWaiting(); me = next; parked = null; show(); });
  watchAway(document, relock);
} catch (error) {
  console.error(error);
  stopWaiting();
  root.replaceChildren(h('p', {class: 'loading'}, /[\u4e00-\u9fff]/.test(error?.message) ? error.message : '打不開，請重新整理或換瀏覽器'),
    h('button', {id: 'reload', type: 'button', class: 'btn reload', onclick: () => location.reload()}, '重新整理'));
}

// 正式模式裡不需要連 Firebase 的部分：錯誤訊息、紀錄欄位、財務健檢跨裝置合併。
// 真正的資料庫與安全規則要用 tools/rules-check.mjs 對真的專案測。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {toChinese, pickEntry, sortEntries, financeChanges, readFinance, storedSection, DELETE, SDK_URL}
  from '../assets/store-firebase.js';
import {emptyFinance} from '../assets/calc.js';

const paths = changes => changes.map(([path, value]) => [path.join('.'), value === DELETE ? 'DELETE' : 'set']);

/** 模擬資料庫：把 changes 套到一份內容上（跟 Firestore 的 mergeFields 一樣：整個路徑換掉或刪掉） */
function apply(doc, changes) {
  const out = structuredClone(doc);
  for (const [path, value] of changes) {
    let node = out;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    if (value === DELETE) delete node[path.at(-1)];
    else node[path.at(-1)] = structuredClone(value);
  }
  return out;
}

const fixed = (id, amount = 100, name = id) =>
  ({id, name, cycleMonths: 1, amount, category: '🏠 生活', type: '必要', startMonth: '2026-01', endMonth: null,
    method: '', chargeNote: '', dueNote: ''});

test('錯誤訊息一律中文，自己丟的中文原樣保留', () => {
  assert.equal(toChinese({code: 'permission-denied', message: 'Missing or insufficient permissions.'}).message, '沒有權限');
  assert.equal(toChinese({code: 'auth/invalid-credential'}).message, 'Email 或密碼不對');
  assert.equal(toChinese({code: 'auth/email-already-in-use'}).message, '這個 Email 已經註冊過了');
  assert.equal(toChinese({code: 'auth/api-key-not-valid.-please-pass-a-valid-api-key.'}).message,
    '網站的 Firebase 設定不對，請告訴 Edward');
  assert.match(toChinese({code: 'internal', message: 'boom'}).message, /^出了點問題.*internal/);
  const mine = new Error('帳號還沒開通');
  assert.equal(toChinese(mine), mine);
});

test('紀錄只留規則允許的欄位，id 與日期要合格', () => {
  const entry = {id: '3f1c-uuid_1', kind: 'expense', date: '2026-12-10', amount: 100, category: '🍔 餐食',
    type: '必要', note: '', method: '', createdAt: 1, oldDate: '2026-11-01', extra: 'x'};
  assert.deepEqual(Object.keys(pickEntry(entry)).sort(),
    ['amount', 'category', 'createdAt', 'date', 'id', 'kind', 'method', 'note', 'type']);
  assert.throws(() => pickEntry({...entry, date: '2026/12/10'}), /日期/);
  assert.throws(() => pickEntry({...entry, id: 'a.b'}), /編號/);
  assert.throws(() => pickEntry({...entry, id: ''}), /編號/);
  assert.deepEqual(sortEntries([{date: '2026-12-02', createdAt: 1}, {date: '2026-12-01', createdAt: 5}, null])
    .map(e => e.date), ['2026-12-01', '2026-12-02']);
});

test('沒存過：讀出來是空白健檢', () => {
  assert.deepEqual(readFinance(undefined), emptyFinance());
  assert.deepEqual(readFinance({}), emptyFinance());
});

test('存進去再讀出來一樣（含固定支出順序）', () => {
  const finance = {
    ...emptyFinance(),
    fixed: [fixed('b'), fixed('a'), fixed('c')],
    budgets: {'🍔 餐食': 5000, '🏠 生活': 0},
    liabilities: {start: [{kind: '信用貸款', total: 1, remaining: 1, periodsLeft: 1, monthly: 1, rate: 1, note: ''}], end: []},
    savings: {start: [{currency: '台幣', amount: 3, rate: 1}], end: [{currency: '美元', amount: 2, rate: 32}]},
    goals: [{name: '旅遊', target: 1, saved: 0, monthly: 1}],
  };
  finance.assets.end.fund = 9;
  const {changes, next} = financeChanges({}, finance);
  const doc = apply({}, changes);
  assert.deepEqual(readFinance(doc), finance);
  assert.deepEqual(readFinance(next), finance); // 這台裝置記住的內容跟資料庫讀出來一樣
});

test('只寫有變的那一項，沒變的不寫', () => {
  const base = financeChanges({}, {fixed: [fixed('a'), fixed('b')], budgets: {'🍔 餐食': 1, '🏠 生活': 2}}).next;
  const {changes} = financeChanges(base, {fixed: [fixed('a'), fixed('b', 999)], budgets: {'🍔 餐食': 1, '🏠 生活': 3}});
  assert.deepEqual(paths(changes), [['fixed.b', 'set'], ['budgets.🏠 生活', 'set']]);
  assert.deepEqual(financeChanges(base, {fixed: [fixed('a'), fixed('b')]}).changes, []);
  const withAssets = financeChanges({}, {assets: emptyFinance().assets}).next;
  const end = {...emptyFinance().assets.end, stock: 5};
  assert.deepEqual(paths(financeChanges(withAssets, {assets: {start: emptyFinance().assets.start, end}}).changes),
    [['assets.end.stock', 'set']]);
});

test('兩台裝置：舊畫面只改一項，不會蓋掉別台的修改', () => {
  // 兩台都讀到同一份
  const server0 = apply({}, financeChanges({}, {fixed: [fixed('a'), fixed('b')], goals: [{name: '旅遊', target: 1}]}).changes);
  const phone = structuredClone(server0), laptop = structuredClone(server0);

  // 手機：改 a 的金額、新增 c、新增目標「退休金」
  const p = financeChanges(phone, {fixed: [fixed('a', 500), fixed('b'), fixed('c')],
    goals: [{name: '旅遊', target: 1}, {name: '退休金', target: 9}]});
  const server1 = apply(server0, p.changes);

  // 電腦（還是舊畫面）：只刪掉 b、改旅遊目標
  const l = financeChanges(laptop, {fixed: [fixed('a')], goals: [{name: '旅遊', target: 2}]});
  assert.deepEqual(paths(l.changes), [['fixed.b', 'DELETE'], ['goals.旅遊', 'set']]);
  const server2 = apply(server1, l.changes);

  const result = readFinance(server2);
  assert.deepEqual(result.fixed.map(f => [f.id, f.amount]), [['a', 500], ['c', 100]]);
  assert.deepEqual(result.goals.map(g => [g.name, g.target]).sort(), [['旅遊', 2], ['退休金', 9]]);
});

test('固定支出插在中間：只寫新的那一項，順序正確', () => {
  const base = financeChanges({}, {fixed: [fixed('a'), fixed('b')]}).next;
  const {changes, next} = financeChanges(base, {fixed: [fixed('a'), fixed('new'), fixed('b')]});
  assert.deepEqual(paths(changes), [['fixed.new', 'set']]);
  assert.ok(next.fixed.a.pos < next.fixed.new.pos && next.fixed.new.pos < next.fixed.b.pos);
  assert.deepEqual(readFinance(apply(base, changes)).fixed.map(f => f.id), ['a', 'new', 'b']);
});

test('負債、存款以種類／幣別為鍵；不認得的區塊丟錯', () => {
  assert.deepEqual(Object.keys(storedSection('savings', {start: [{currency: '日幣', amount: 1, rate: 0.2}], end: []}).start), ['日幣']);
  assert.deepEqual(storedSection('liabilities', {start: [{kind: ''}, null], end: undefined}), {start: {}, end: {}});
  assert.throws(() => financeChanges({}, {status: 'approved'}), /格式/);
});

test('Service Worker 存的 Firebase 程式版本跟 store-firebase.js 一致', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.equal(sw.match(/const SDK = '([^']+)'/)[1], SDK_URL);
});

test('安全規則：沒有放行全部的寫法，roles 不能寫', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const code = rules.split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
  assert.ok(!/allow[^;]*:\s*if\s+true\s*;/.test(code));
  assert.ok(!/match\s+\/\{document=\*\*\}/.test(code));
  assert.match(code, /match \/roles\/\{uid\} \{[^}]*allow write: if false;/);
  assert.match(code, /request\.resource\.data\.status == 'pending'/);
  assert.match(code, /request\.resource\.data\.number == null/);
});

// ---------- 用假的 Firebase 模組跑 firebaseStore（不連網路） ----------
import {firebaseStore, SERVER_ONLY, LEFT_ON_DEVICE} from '../assets/store-firebase.js';
import {wantsDemo} from '../assets/store.js';

function fakeSdk({online, user, server = {}, cache = {}, memberError = null, clearFails = false}) {
  const offline = () => Promise.reject(Object.assign(new Error('Failed to get document because the client is offline.'), {code: 'unavailable'}));
  const snap = (r, data, fromCache) => ({id: r.id, ref: r, exists: () => data !== undefined, data: () => data, metadata: {fromCache}});
  const children = (store, path) => Object.keys(store).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'))
    .map(k => snap({path: k, id: k.split('/').at(-1)}, store[k], store === cache));
  const fromServer = r => online ? Promise.resolve(snap(r, server[r.path], false)) : offline();
  const listServer = q => online ? Promise.resolve({docs: children(server, q.path)}) : offline();
  let current = user;
  const subs = new Set();
  const auth = {get currentUser() { return current; }};
  return {
    app: {initializeApp: () => ({})},
    auth: {
      getAuth: () => auth,
      onAuthStateChanged: (a, fn) => { subs.add(fn); queueMicrotask(() => fn(current)); return () => subs.delete(fn); },
      signOut: async () => { current = null; subs.forEach(fn => fn(null)); },
    },
    firestore: {
      persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}),
      initializeFirestore: () => ({}), getFirestore: () => ({}),
      doc: (db, ...p) => ({path: p.join('/'), id: p.at(-1)}),
      collection: (db, ...p) => ({path: p.join('/')}),
      getDoc: fromServer, getDocFromServer: fromServer,
      getDocFromCache: r => r.path in cache ? Promise.resolve(snap(r, cache[r.path], true)) : offline(),
      getDocs: listServer, getDocsFromServer: listServer,
      getDocsFromCache: q => Promise.resolve({docs: children(cache, q.path)}),
      onSnapshot: (r, next, error) => {
        queueMicrotask(() => memberError ? error(memberError) : next(snap(r, cache[r.path] ?? server[r.path], !online)));
        return () => {};
      },
      waitForPendingWrites: async () => {}, terminate: async () => {},
      clearIndexedDbPersistence: async () => { if (clearFails) throw Object.assign(new Error('x'), {code: 'failed-precondition'}); },
    },
  };
}
const CONFIG = {firebase: {apiKey: 'x', projectId: 'x'}};
const firstMember = store => new Promise(resolve => store.onAuth(m => { if (m) resolve(m); }));

test('管理員離線：名單、使用狀況、月份、備份時間不用暫存，直接說要連網路', async t => {
  t.mock.method(console, 'warn', () => {});
  const admin = {uid: 'boss', email: 'boss@x.tw'};
  const cache = {
    'roles/boss': {admin: true},
    'members/boss': {uid: 'boss', status: 'approved'},
    'members/c1': {uid: 'c1', name: '只在暫存的人', createdAt: 1},
    'usage/c1': {days: ['2026-12-01'], opens: 1, entries: 1, lastAt: 1},
    'users/c1/months/2026-12': {entries: {}},
    'meta/backup': {at: 5},
  };
  const store = await firebaseStore(CONFIG, fakeSdk({online: false, user: admin, cache}));
  const me = await firstMember(store);
  assert.equal(me.isAdmin, true);
  for (const op of [() => store.listMembers(), () => store.getUsage('c1'), () => store.listMonths('c1'),
    () => store.getBackupAt(), () => store.getMonth('c1', '2026-12'), () => store.getFinance('c1'),
    () => store.getMaterialDays('c1'), () => store.setMember('c1', {status: 'approved'})]) {
    await assert.rejects(op(), new RegExp(SERVER_ONLY));
  }
  // 管理員自己的帳一樣可以離線讀（沒看過就當作空的）
  assert.deepEqual(await store.getMonth('boss', '2026-12'), []);
});

test('管理員有網路：只讀伺服器的內容', async t => {
  t.mock.method(console, 'warn', () => {});
  const admin = {uid: 'boss', email: 'boss@x.tw'};
  const server = {'roles/boss': {admin: true}, 'members/boss': {uid: 'boss', status: 'approved'},
    'members/c2': {uid: 'c2', createdAt: 2}, 'members/c1': {uid: 'c1', createdAt: 1}};
  const cache = {'members/stale': {uid: 'stale', createdAt: 0}};
  const store = await firebaseStore(CONFIG, fakeSdk({online: true, user: admin, server, cache}));
  await firstMember(store);
  assert.deepEqual((await store.listMembers()).map(m => m.uid), ['c1', 'c2']);
});

test('讀自己的會員資料被規則擋：顯示 denied，不是連不上網路', async t => {
  t.mock.method(console, 'warn', () => {});
  const store = await firebaseStore(CONFIG, fakeSdk({online: true, user: {uid: 'u1', email: 'a@x.tw'},
    memberError: Object.assign(new Error('Missing or insufficient permissions.'), {code: 'permission-denied'})}));
  assert.equal((await firstMember(store)).status, 'denied');
});

test('登出時暫存清不掉：跳提示', async t => {
  t.mock.method(console, 'warn', () => {});
  const user = {uid: 'u1', email: 'a@x.tw'};
  const store = await firebaseStore(CONFIG, fakeSdk({online: true, user, clearFails: true,
    server: {'members/u1': {uid: 'u1', status: 'approved'}}}));
  await firstMember(store);
  await store.getMonth('u1', '2026-12'); // 讓資料庫開起來
  const notes = [];
  store.onWriteError(text => notes.push(text));
  await store.logout();
  assert.deepEqual(notes, [LEFT_ON_DEVICE]);
});

test('?demo=1 只在本機網址有效，會記住，?demo=0 取消', () => {
  const m = new Map(), storage = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)};
  const at = (hostname, search = '') => ({hostname, search});
  assert.equal(wantsDemo(at('localhost'), storage), false);
  assert.equal(wantsDemo(at('localhost', '?demo=1'), storage), true);
  assert.equal(wantsDemo(at('127.0.0.1'), storage), true);
  assert.equal(wantsDemo(at('jonesgoober8433-lab.github.io', '?demo=1'), storage), false);
  assert.equal(wantsDemo(at('localhost', '?demo=0'), storage), false);
  assert.equal(wantsDemo(at('localhost'), storage), false);
  assert.equal(wantsDemo(undefined, storage), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {demoStore} from '../assets/store-demo.js';
import {createStore} from '../assets/store.js';
import {emptyFinance} from '../assets/calc.js';
import {taipeiDate} from '../assets/city.js';

const memory = () => {
  const m = new Map();
  return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)};
};
const entry = (id, date = '2026-12-10', amount = 100) =>
  ({id, kind:'expense', date, amount, category:'🍔 餐食', type:'必要', note:'', method:'', createdAt:1});
const current = store => new Promise(resolve => { const off = store.onAuth(m => { queueMicrotask(() => off()); resolve(m); }); });

const ADMIN = ['admin@demo', 'admin123'], A = ['a@x.tw', 'secret1'], B = ['b@x.tw', 'secret2'];
const signUp = (s, [email, password], name = '測試') => s.register({name, email, password});
const signIn = (s, [email, password]) => s.login(email, password);

/** 管理員、A（已核准）、B（待開通）；回傳時登入者是 A */
async function setup() {
  const storage = memory(), s = demoStore(storage);
  await signUp(s, ADMIN);
  const a = await signUp(s, A), b = await signUp(s, B);
  await signIn(s, ADMIN);
  await s.setMember(a.uid, {status:'approved', number:'012'});
  await signIn(s, A);
  return {s, storage, a, b};
}

test('註冊後是待開通、沒有編號、有同意時間', async () => {
  const s = demoStore(memory());
  const m = await signUp(s, A, ' 王小明 ');
  assert.equal(m.status, 'pending');
  assert.equal(m.number, null);
  assert.equal(m.name, '王小明');
  assert.equal(m.isAdmin, false);
  assert.ok(m.consentAt > 0 && m.createdAt > 0);
  assert.ok(!('pw' in m));
  assert.deepEqual(await current(s), m);
});
test('admin@demo 是管理員，不出現在會員名單', async () => {
  const s = demoStore(memory());
  const admin = await signUp(s, ADMIN);
  assert.deepEqual([admin.isAdmin, admin.status], [true, 'approved']);
  await signUp(s, A);
  await signIn(s, ADMIN);
  assert.deepEqual((await s.listMembers()).map(m => m.email), ['a@x.tw']);
});
test('註冊欄位檢查、Email 不分大小寫不能重複', async () => {
  const s = demoStore(memory());
  await signUp(s, A);
  await assert.rejects(signUp(s, [' A@X.TW ', 'secret9']), /註冊過/);
  await assert.rejects(signUp(s, ['c@x.tw', '123']), /密碼/);
  await assert.rejects(signUp(s, ['c@x.tw', 'secret9'], '  '), /姓名/);
  await assert.rejects(signUp(s, ['不是信箱', 'secret9']), /Email/);
});
test('登入、登出、重開仍登入、密碼不存明碼', async () => {
  const storage = memory(), s = demoStore(storage);
  await signUp(s, A);
  assert.equal((await current(demoStore(storage))).email, 'a@x.tw');
  assert.ok(!storage.getItem('baby-ledger-demo-v1').includes('secret1'));
  await s.logout();
  assert.equal(await current(demoStore(storage)), null);
  await assert.rejects(s.login('a@x.tw', 'wrong-password'), /不對/);
  await assert.rejects(s.login('no@x.tw', 'secret1'), /不對/);
  assert.equal((await s.login(' A@x.tw ', 'secret1')).email, 'a@x.tw');
  await assert.rejects(s.resetPassword('a@x.tw'), /示範模式/);
});
test('onAuth 只在身分有變時通知，可以取消', async () => {
  const s = demoStore(memory()), seen = [];
  const off = s.onAuth(m => seen.push(m?.email ?? null));
  await new Promise(r => setImmediate(r));
  await signUp(s, A);
  await s.touchUsage((await current(s)).uid, {open:true});
  await s.logout();
  off();
  await signIn(s, A);
  assert.deepEqual(seen, [null, 'a@x.tw', null]);
});
test('待開通不能寫任何資料，但可以記使用次數', async () => {
  const {s, b} = await setup();
  await signIn(s, B);
  await assert.rejects(s.putEntry(b.uid, entry('1')), /開通/);
  await assert.rejects(s.deleteEntry(b.uid, '2026-12-10', '1'), /開通/);
  await assert.rejects(s.saveFinance(b.uid, {budgets:{}}), /開通/);
  await assert.rejects(s.addMaterialDay(b.uid, '2026-12-10'), /開通/);
  await s.touchUsage(b.uid, {open:true});
  assert.deepEqual(await s.getMonth(b.uid, '2026-12'), []);
});
test('不同 id 都保留、同 id 再寫仍是一筆、可刪、分月存', async () => {
  const {s, a} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await s.putEntry(a.uid, entry('2'));
  await s.putEntry(a.uid, entry('1', '2026-12-10', 250));
  await s.putEntry(a.uid, entry('3', '2026-11-30'));
  assert.deepEqual((await s.getMonth(a.uid, '2026-12')).map(x => [x.id, x.amount]).sort(), [['1', 250], ['2', 100]]);
  assert.equal((await s.getMonth(a.uid, '2026-11')).length, 1);
  await s.deleteEntry(a.uid, '2026-12-10', '1');
  assert.deepEqual((await s.getMonth(a.uid, '2026-12')).map(x => x.id), ['2']);
  await assert.rejects(s.putEntry(a.uid, entry('4', '2026/12/10')), /日期/);
});
test('moveEntry：換月份一次完成，同月份就是改寫', async () => {
  const {s, a, b} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await s.moveEntry(a.uid, '2026-12-10', entry('1', '2026-11-30', 300));
  assert.deepEqual(await s.getMonth(a.uid, '2026-12'), []);
  assert.deepEqual((await s.getMonth(a.uid, '2026-11')).map(x => [x.id, x.amount]), [['1', 300]]);
  await s.moveEntry(a.uid, '2026-11-30', entry('1', '2026-11-02', 400));
  assert.deepEqual((await s.getMonth(a.uid, '2026-11')).map(x => [x.date, x.amount]), [['2026-11-02', 400]]);
  await assert.rejects(s.moveEntry(a.uid, '2026/11/02', entry('1')), /日期/);
  await signIn(s, B);
  await assert.rejects(s.moveEntry(b.uid, '2026-11-02', entry('1')), /開通/);
  await assert.rejects(s.moveEntry(a.uid, '2026-11-02', entry('1')), /權限/);
});
test('示範模式：onWriteError 可取消、reapply 不開放', async () => {
  const {s} = await setup();
  const off = s.onWriteError(() => {});
  assert.equal(typeof off, 'function');
  off();
  await assert.rejects(s.reapply({name: '王'}), /權限/);
});
test('兩個分頁共用同一份儲存，不互相覆蓋', async () => {
  const {s, storage, a} = await setup();
  const other = demoStore(storage);
  await s.putEntry(a.uid, entry('1'));
  await other.putEntry(a.uid, entry('2'));
  assert.equal((await s.getMonth(a.uid, '2026-12')).length, 2);
});
test('停用後不能寫，讀得到舊資料', async () => {
  const {s, a} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await signIn(s, ADMIN);
  await s.setMember(a.uid, {status:'disabled'});
  await signIn(s, A);
  await assert.rejects(s.putEntry(a.uid, entry('2')), /開通|停用/);
  assert.equal((await s.getMonth(a.uid, '2026-12')).length, 1);
});
test('財務健檢只換有給的欄位；建材日期不重複', async () => {
  const {s, a} = await setup();
  assert.deepEqual(await s.getFinance(a.uid), emptyFinance());
  await s.saveFinance(a.uid, {budgets:{'🍔 餐食':5000}});
  await s.saveFinance(a.uid, {goals:[{name:'旅遊', target:1, saved:0, monthly:1}]});
  const f = await s.getFinance(a.uid);
  assert.deepEqual([f.budgets['🍔 餐食'], f.goals.length, f.fixed], [5000, 1, []]);
  await s.addMaterialDay(a.uid, '2026-12-10');
  await s.addMaterialDay(a.uid, '2026-12-10');
  assert.deepEqual(await s.getMaterialDays(a.uid), ['2026-12-10']);
});
test('看不到也改不到別人的資料', async () => {
  const {s, a, b} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await signIn(s, B);
  for (const op of [
    () => s.getMonth(a.uid, '2026-12'), () => s.getFinance(a.uid), () => s.getMaterialDays(a.uid),
    () => s.putEntry(a.uid, entry('2')), () => s.deleteEntry(a.uid, '2026-12-10', '1'),
    () => s.saveFinance(a.uid, {}), () => s.addMaterialDay(a.uid, '2026-12-10'), () => s.touchUsage(a.uid, {open:true}),
  ]) await assert.rejects(op(), /權限/);
  await s.logout();
  await assert.rejects(s.getMonth(b.uid, '2026-12'), /權限/);
});
test('會員不能用管理員功能', async () => {
  const {s, a} = await setup();
  for (const op of [
    () => s.listMembers(), () => s.setMember(a.uid, {status:'approved', number:'001'}), () => s.getUsage(a.uid),
    () => s.listMonths(a.uid), () => s.deleteClientData(a.uid), () => s.getBackupAt(), () => s.setBackupAt(1),
  ]) await assert.rejects(op(), /權限/);
});
test('使用狀況：天數、開啟次數、筆數', async () => {
  const {s, a} = await setup();
  await s.touchUsage(a.uid, {open:true});
  await s.touchUsage(a.uid, {open:true});
  await s.touchUsage(a.uid, {entry:true});
  await signIn(s, ADMIN);
  const u = await s.getUsage(a.uid);
  assert.deepEqual([u.days, u.opens, u.entries], [[taipeiDate(u.lastAt)], 2, 1]);
});
test('管理員只能看客戶資料、改狀態與編號、記備份時間', async () => {
  const {s, a, b} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await s.putEntry(a.uid, entry('2', '2026-11-30'));
  await signIn(s, ADMIN);
  assert.equal((await s.getMonth(a.uid, '2026-12')).length, 1);
  assert.deepEqual(Object.keys(await s.listMonths(a.uid)).sort(), ['2026-11', '2026-12']);
  await assert.rejects(s.putEntry(a.uid, entry('3')), /權限/);
  await assert.rejects(s.saveFinance(a.uid, {}), /權限/);
  await s.setMember(b.uid, {number:'013', email:'hack@x.tw'});
  const m = (await s.listMembers()).find(x => x.uid === b.uid);
  assert.deepEqual([m.number, m.status, m.email], ['013', 'pending', 'b@x.tw']);
  await assert.rejects(s.setMember(b.uid, {status:'boss'}), /狀態/);
  assert.equal(await s.getBackupAt(), null);
  await s.setBackupAt(123);
  assert.equal(await s.getBackupAt(), 123);
});
test('刪除客戶資料：資料、會員、登入帳號都清掉', async () => {
  const {s, a} = await setup();
  await s.putEntry(a.uid, entry('1'));
  await s.touchUsage(a.uid, {open:true});
  const admin = await signIn(s, ADMIN);
  await s.deleteClientData(a.uid);
  assert.deepEqual((await s.listMembers()).map(m => m.email), ['b@x.tw']);
  assert.deepEqual(await s.getMonth(a.uid, '2026-12'), []);
  assert.deepEqual((await s.getUsage(a.uid)).days, []);
  await assert.rejects(s.deleteClientData(admin.uid), /管理員/);
  await assert.rejects(signIn(s, A), /不對/);
});
test('createStore：沒有 firebase 設定就是示範模式', async () => {
  globalThis.localStorage = memory();
  try {
    const s = await createStore({firebase:null});
    assert.equal(s.mode, 'demo');
    assert.equal((await signUp(s, A)).status, 'pending');
  } finally { delete globalThis.localStorage; }
});

// ---------- 沒有網路：不能記帳或修改（示範模式也一樣） ----------
import {onlineOnly, OFFLINE_TEXT} from '../assets/store.js';

test('沒有網路時：記帳、修改、刪除、零花費、健檢一律擋下；瀏覽照常', async () => {
  assert.equal(OFFLINE_TEXT, '目前沒有網路，請等待有網路的時候再進行');
  const nav = {onLine: true};
  const s = onlineOnly(demoStore(memory()), nav);
  await s.register({name: '管理員', email: 'admin@demo', password: 'admin123'});
  const a = await s.register({name: '王小明', email: 'ming@x.tw', password: 'secret1'});
  await s.login('admin@demo', 'admin123');
  await s.setMember(a.uid, {status: 'approved'});
  await s.login('ming@x.tw', 'secret1');
  await s.putEntry(a.uid, entry('1'));
  await s.saveFinance(a.uid, {budgets: {'🍔 餐食': 1}});

  nav.onLine = false;
  for (const write of [() => s.putEntry(a.uid, entry('2')), () => s.moveEntry(a.uid, '2026-12-10', entry('1', '2026-11-01')),
    () => s.deleteEntry(a.uid, '2026-12-10', '1'), () => s.saveFinance(a.uid, {budgets: {}}),
    () => s.addMaterialDay(a.uid, '2026-12-10')]) {
    await assert.rejects(write(), {message: OFFLINE_TEXT});
  }
  assert.deepEqual((await s.getMonth(a.uid, '2026-12')).map(e => e.id), ['1']); // 讀照常、什麼都沒被改
  assert.equal((await s.getFinance(a.uid)).budgets['🍔 餐食'], 1);

  nav.onLine = true; // 網路回來馬上可以
  await s.putEntry(a.uid, entry('2'));
  assert.equal((await s.getMonth(a.uid, '2026-12')).length, 2);
});

test('createStore 回傳的 store 已經套上沒網路的保護', async () => {
  const s = await createStore({firebase: null});
  assert.equal(s.putEntry.name, 'onlineOnly');
});

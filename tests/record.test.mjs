import test from 'node:test';
import assert from 'node:assert/strict';
import {demoStore} from '../assets/store-demo.js';
import {saveRecord, zeroSpend, defaultType} from '../assets/record.js';
import {shiftMonth} from '../assets/month.js';

const NOW = Date.parse('2026-12-10T04:00:00Z'); // 台北 12/10 中午
const DAY = 86400000;

async function setup() {
  const map = new Map();
  const store = demoStore({getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v)});
  const {uid} = await store.register({name: '測', email: 'admin@demo', password: '123456'});
  const entries = () => store.getUsage(uid).then(u => u.entries);
  return {store, uid, entries};
}
const draft = (extra = {}) => ({id: 'd1', kind: 'expense', date: '2026-12-10', amount: '１，２００',
  category: '🍔 餐食', note: '', method: '', ...extra});

test('同一 draft.id 送兩次只有一筆，第二次不給建材、不重複計次', async () => {
  const {store, uid, entries} = await setup();
  const first = await saveRecord(store, uid, draft(), NOW);
  const second = await saveRecord(store, uid, draft(), NOW + 1000);
  assert.deepEqual([first.awarded, second.awarded], [true, false]);
  assert.deepEqual(first.entry, {id: 'd1', kind: 'expense', date: '2026-12-10', amount: 1200,
    category: '🍔 餐食', type: '必要', note: '', method: '', createdAt: NOW});
  assert.deepEqual(await store.getMonth(uid, '2026-12'), [first.entry]);
  assert.equal(second.entry.createdAt, NOW);
  assert.equal(await entries(), 1);
});

test('連點（沒等第一次完成）只存一筆、只算一次', async () => {
  const {store, uid, entries} = await setup();
  const results = await Promise.all([saveRecord(store, uid, draft(), NOW), saveRecord(store, uid, draft(), NOW)]);
  assert.deepEqual(results.map(r => r.awarded), [true, false]);
  assert.equal((await store.getMonth(uid, '2026-12')).length, 1);
  assert.equal(await entries(), 1);
});

test('補記上個月：該月有這筆，建材日期是今天', async () => {
  const {store, uid} = await setup();
  const {awarded} = await saveRecord(store, uid, draft({date: '2026-11-03'}), NOW);
  assert.equal(awarded, true);
  assert.equal((await store.getMonth(uid, '2026-11')).length, 1);
  assert.deepEqual(await store.getMaterialDays(uid), ['2026-12-10']);
});

test('建材日期用台北時間', async () => {
  const {store, uid} = await setup();
  await saveRecord(store, uid, draft(), Date.parse('2026-12-10T16:00:00Z'));
  assert.deepEqual(await store.getMaterialDays(uid), ['2026-12-11']);
});

test('零花費一天只給一次，隔天再給', async () => {
  const {store, uid, entries} = await setup();
  assert.deepEqual(await zeroSpend(store, uid, NOW), {awarded: true});
  assert.deepEqual(await zeroSpend(store, uid, NOW), {awarded: false});
  assert.equal((await saveRecord(store, uid, draft(), NOW)).awarded, false);
  assert.deepEqual(await zeroSpend(store, uid, NOW + DAY), {awarded: true});
  assert.equal(await entries(), 1);
});

test('類型：儲蓄投資固定儲蓄、收入沒有類型、其他可改', async () => {
  const {store, uid} = await setup();
  const save = extra => saveRecord(store, uid, draft(extra), NOW).then(r => r.entry.type);
  assert.equal(await save({id: 'a', category: '📈 儲蓄投資', type: '想要'}), '儲蓄');
  assert.equal(await save({id: 'b', kind: 'income', category: '💰 主動收入', type: '必要'}), '');
  assert.equal(await save({id: 'c', category: '🛍️ 消費'}), '想要');
  assert.equal(await save({id: 'e', category: '🛍️ 消費', type: '必要'}), '必要');
  assert.equal(defaultType('🏠 生活'), '必要');
});

test('不合格的輸入不寫入', async () => {
  const {store, uid} = await setup();
  for (const bad of [{amount: '0'}, {amount: ''}, {category: ''}, {category: '💰 主動收入'},
    {kind: 'income'}, {date: ''}, {date: '2026-02-30'}, {id: ''}]) {
    await assert.rejects(saveRecord(store, uid, draft(bad), NOW), Error, JSON.stringify(bad));
  }
  assert.deepEqual(await store.listMonths(uid), {});
  assert.deepEqual(await store.getMaterialDays(uid), []);
});

test('修改換月份：舊月份拿掉、不多一筆、不給建材不計次', async () => {
  const {store, uid, entries} = await setup();
  await saveRecord(store, uid, draft(), NOW);
  const {entry, awarded} = await saveRecord(store, uid,
    draft({oldDate: '2026-12-10', date: '2026-11-30', amount: '50'}), NOW + DAY);
  assert.equal(awarded, false);
  assert.equal(entry.createdAt, NOW);
  assert.ok(!('oldDate' in entry));
  assert.deepEqual(await store.getMonth(uid, '2026-12'), []);
  assert.deepEqual(await store.getMonth(uid, '2026-11'), [entry]);
  assert.deepEqual(await store.getMaterialDays(uid), ['2026-12-10']);
  assert.equal(await entries(), 1);
});

test('刪掉紀錄不收回建材', async () => {
  const {store, uid} = await setup();
  await saveRecord(store, uid, draft(), NOW);
  await store.deleteEntry(uid, '2026-12-10', 'd1');
  assert.deepEqual(await store.getMaterialDays(uid), ['2026-12-10']);
});

test('shiftMonth 跨年', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-05', 1), '2026-06');
});

test('換月份修改時寫入失敗：原本那筆還在', async () => {
  const {store, uid} = await setup();
  const {entry} = await saveRecord(store, uid, draft(), NOW);
  const broken = {...store, moveEntry: async () => { throw new Error('寫入失敗'); }};
  await assert.rejects(saveRecord(broken, uid, draft({oldDate: '2026-12-10', date: '2026-11-30'}), NOW), /寫入失敗/);
  assert.deepEqual(await store.getMonth(uid, '2026-12'), [entry]);
  assert.deepEqual(await store.getMonth(uid, '2026-11'), []);
});

test('帳寫進去了但建材失敗：算存好，不丟錯', async t => {
  t.mock.method(console, 'warn', () => {});
  const {store, uid, entries} = await setup();
  const broken = {...store, addMaterialDay: async () => { throw new Error('建材失敗'); }};
  const {entry, awarded} = await saveRecord(broken, uid, draft(), NOW);
  assert.equal(awarded, false);
  assert.deepEqual(await store.getMonth(uid, '2026-12'), [entry]);
  assert.equal(await entries(), 1);
});

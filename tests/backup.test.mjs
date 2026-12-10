import test from 'node:test';
import assert from 'node:assert/strict';
import {demoStore} from '../assets/store-demo.js';
import {buildBackup, nextNumber, numberHint, parseNumber, backupDays, exportLabel} from '../assets/backup.js';

const memory = () => {
  const m = new Map();
  return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v))};
};
const entry = (id, date, extra) =>
  ({id, kind: 'expense', date, amount: 100, category: '🍔 餐食', type: '必要', note: '', method: '', createdAt: 1, ...extra});

/** A（012，兩個月的帳）、B（沒編號）；回傳時登入者是管理員 */
async function setup() {
  const s = demoStore(memory());
  await s.register({name: '管理員', email: 'admin@demo', password: 'admin123'});
  const a = await s.register({name: '王小明', email: 'ming@x.tw', password: 'secret1'});
  const b = await s.register({name: '陳大華', email: 'hua@x.tw', password: 'secret2'});
  await s.login('admin@demo', 'admin123');
  await s.setMember(a.uid, {status: 'approved', number: '012'});
  await s.setMember(b.uid, {status: 'approved'});
  await s.login('ming@x.tw', 'secret1');
  await s.putEntry(a.uid, entry('2', '2026-12-10', {note: '=x,"y', method: '現金'}));
  await s.putEntry(a.uid, entry('1', '2026-11-30', {kind: 'income', amount: 50000, category: '💰 主動收入', type: ''}));
  await s.saveFinance(a.uid, {budgets: {'🍔 餐食': 8000}});
  await s.addMaterialDay(a.uid, '2026-12-10');
  await s.touchUsage(a.uid, {open: true, entry: true});
  await s.login('hua@x.tw', 'secret2');
  await s.putEntry(b.uid, entry('3', '2026-12-01'));
  await s.login('admin@demo', 'admin123');
  return {s, a, b};
}

test('下一個編號接在 Notion 最大號與後台已用的號碼之後', () => {
  assert.equal(nextNumber([]), '456');
  assert.equal(nextNumber([{number: '460'}]), '461');
  assert.equal(nextNumber([{number: '012'}, {number: null}, {number: 'abc'}]), '456');
  assert.equal(nextNumber([], 7), '008');
});

test('新號碼只給下限提醒，不幫忙帶入（Notion 之後的號碼後台不知道）', () => {
  assert.equal(numberHint([{number: '460'}]), '新號碼至少 461，請先到 Notion 確認最大編號');
  assert.equal(numberHint([]), '新號碼至少 456，請先到 Notion 確認最大編號');
});

test('編號輸入：全形轉半形、補成三碼、空白＝清掉、其他不收', () => {
  assert.equal(parseNumber(' １２ '), '012');
  assert.equal(parseNumber('456'), '456');
  assert.equal(parseNumber('0012'), '012');
  assert.equal(parseNumber('012'), '012');
  assert.equal(parseNumber('  '), null);
  for (const bad of ['a@x.tw', '12a', '-1', '1234567']) assert.throws(() => parseNumber(bad), /數字/);
});

test('超過 30 天沒備份才提醒', () => {
  const day = 86400000, now = 100 * day;
  assert.equal(backupDays(null, now), null);
  assert.equal(backupDays(now - 30 * day, now), 30);
  assert.equal(backupDays(now - 31.5 * day, now), 31);
});

test('CSV：BOM、表頭、依日期排序、公式字元與引號都處理過', async () => {
  const {s, a} = await setup();
  const {csv} = await buildBackup(s, [a.uid]);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0], '編號,日期,收支,金額,類別,類型,備註,付款方式');
  assert.equal(lines.length, 3);
  assert.equal(lines[1], '"012","2026-11-30","收入","50000","💰 主動收入","","",""');
  assert.equal(lines[2], '"012","2026-12-10","支出","100","🍔 餐食","必要","\'=x,""y","現金"');
});

test('JSON 是完整版：帳、財務健檢、建材、使用狀況', async () => {
  const {s, a} = await setup();
  const data = JSON.parse((await buildBackup(s, [a.uid])).json);
  assert.equal(data.members.length, 1);
  const [m] = data.members;
  assert.equal(m.number, '012');
  assert.equal(m.status, 'approved');
  assert.deepEqual(Object.keys(m.months).sort(), ['2026-11', '2026-12']);
  assert.equal(m.finance.budgets['🍔 餐食'], 8000);
  assert.deepEqual(m.materialDays, ['2026-12-10']);
  assert.equal(m.usage.entries, 1);
});

test('CSV 與 JSON 不含姓名與 Email；沒編號的用 uid 前幾碼分得出來', async () => {
  const {s, a, b} = await setup();
  const {json, csv} = await buildBackup(s, [a.uid, b.uid]);
  for (const text of [json, csv]) {
    for (const secret of ['王小明', '陳大華', 'ming@x.tw', 'hua@x.tw', '管理員', 'admin@demo']) {
      assert.ok(!text.includes(secret), secret);
    }
  }
  const label = `新用戶-${b.uid.slice(0, 6)}`;
  assert.equal(exportLabel({uid: b.uid, number: null}), label);
  assert.ok(csv.includes(`"${label}","2026-12-01"`));
  assert.deepEqual(JSON.parse(json).members.map(m => m.number), ['012', label]);
});

test('編號欄被塞了不是數字的東西，匯出也不會帶出去', () => {
  assert.equal(exportLabel({uid: 'abcdef123', number: 'ming@x.tw'}), '新用戶-abcdef');
});

test('不是管理員拿不到；找不到的會員直接失敗，不產生半套備份', async () => {
  const {s, a} = await setup();
  await assert.rejects(buildBackup(s, [a.uid, 'nobody']), /找不到/);
  await s.login('ming@x.tw', 'secret1');
  await assert.rejects(buildBackup(s, [a.uid]), /沒有權限/);
});

test('缺日期或時間的紀錄不會讓整個備份失敗', async () => {
  const {s, a} = await setup();
  const listMonths = s.listMonths;
  s.listMonths = async uid => ({...await listMonths(uid),
    壞資料: [{id: '8', kind: 'expense', amount: 1}, {id: '9', kind: 'expense', amount: 2}]});
  const {csv} = await buildBackup(s, [a.uid]);
  assert.equal(csv.slice(1).trimEnd().split('\r\n').length, 5);
});

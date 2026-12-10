import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyFinance, yearSummary} from '../assets/calc.js';
import {parseFigure, indicatorRows, createSaver, renderHealth} from '../assets/health.js';

test('健檢數字：空白與 0 都合法，小數可以，亂打回 null', () => {
  assert.deepEqual(['', '  ', '0', '12.', '.5', '0.2183', '１，２００', '150000000'].map(parseFigure),
    [0, 0, 0, 12, 0.5, 0.2183, 1200, 150000000]);
  for (const bad of ['-1', 'abc', '1e9', '.', '1.2.3', '1000000000000']) assert.equal(parseFigure(bad), null, bad);
});

test('原表抽驗：收入 100、必要支出 1661 → 1661%', () => {
  const e = (kind, amount, category, type) => ({id: kind + amount, kind, date: '2026-12-01', amount, category, type});
  const year = yearSummary({'2026-12': [e('income', 100, '💰 主動收入', ''), e('expense', 1661, '🍔 餐食', '必要')]}, emptyFinance(), 2026);
  const rows = indicatorRows(year, emptyFinance());
  assert.equal(rows.length, 7);
  assert.equal(rows[1].label, '必要支出佔收入');
  assert.equal(rows[1].text, '1661%');
  assert.deepEqual(rows.map(r => r.ref), ['20% 以上', '50% 以內', '30% 以內', '15% 以內', '100% 以上', '3～6 個月', '30% 以內']);
  assert.equal(rows[5].text, '0.0 個月');
  assert.deepEqual(indicatorRows(yearSummary({}, emptyFinance(), 2026), emptyFinance()).map(r => r.text), Array(7).fill('—'));
});

test('自動存檔：連續輸入合併成一次，只送有改的欄位', async () => {
  const calls = [];
  const saver = createSaver(async p => calls.push(p), {delay: 5});
  saver.queue('budgets', {a: 1});
  saver.queue('budgets', {a: 12});
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(calls, [{budgets: {a: 12}}]);
  assert.deepEqual(saver.pending(), {});
});

test('自動存檔：失敗的內容留著，下次一起重送；新值不被舊值蓋掉', async () => {
  const calls = [], states = [];
  let fail = true, release;
  const saver = createSaver(async p => {
    calls.push(p);
    if (fail) { await new Promise(r => release = r); throw new Error('沒網路'); }
  }, {delay: 1000});
  saver.onState = (state, error) => states.push(error ? `${state}:${error.message}` : state);
  saver.queue('budgets', {a: 1});
  saver.queue('goals', [1]);
  const first = saver.flush();
  saver.queue('budgets', {a: 2}); // 送出途中又改
  release();
  assert.equal(await first, false);
  assert.equal(states.at(-1), 'error:沒網路');
  assert.deepEqual(saver.pending(), {budgets: {a: 2}, goals: [1]});
  fail = false;
  assert.equal(await saver.flush(), true);
  assert.deepEqual(calls.at(-1), {budgets: {a: 2}, goals: [1]});
  assert.deepEqual([saver.pending(), states.at(-1)], [{}, 'saved']);
});

test('自動存檔：一次只送一個，途中改的接著送', async () => {
  const calls = [];
  let release;
  const saver = createSaver(p => { calls.push(p); return new Promise(r => release = r); }, {delay: 1000});
  saver.queue('goals', [1]);
  const done = saver.flush();
  saver.queue('goals', [2]);
  const again = saver.flush();
  assert.equal(calls.length, 1);
  release();
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(calls, [{goals: [1]}, {goals: [2]}]);
  release();
  assert.deepEqual([await done, await again], [true, true]);
});

test('renderHealth 有匯出', () => assert.equal(typeof renderHealth, 'function'));

test('自動存檔：失敗後網路恢復就自動重送', async () => {
  const target = new EventTarget(), calls = [];
  let fail = true;
  const saver = createSaver(async p => { calls.push(p); if (fail) throw new Error('沒網路'); }, {delay: 1000, target});
  target.dispatchEvent(new Event('online'));
  assert.equal(calls.length, 0); // 沒東西要存就不送
  saver.queue('goals', [1]);
  assert.equal(await saver.flush(), false);
  fail = false;
  target.dispatchEvent(new Event('online'));
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual([calls.length, saver.pending()], [2, {}]);
});

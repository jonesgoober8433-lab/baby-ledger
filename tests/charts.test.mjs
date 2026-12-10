import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyFinance, yearSummary, indicators, anyoneCrossedMonth, EXPENSE_CATEGORIES, SAVING_CATEGORY} from '../assets/calc.js';
import {indicatorRows} from '../assets/health.js';
import {share, expenseSlices, monthBars, needWant, gauges, balanceParts, goalBars} from '../assets/charts.js';

const e = (date, kind, amount, category, type = '') => ({id: date + category + amount, date, kind, amount, category, type});
const months = {'2026-01': [e('2026-01-02', 'income', 1000, '💰 主動收入'), e('2026-01-03', 'expense', 300, '🍔 餐食', '必要'),
  e('2026-01-04', 'expense', 100, '🛍️ 消費', '想要')], '2026-03': [e('2026-03-01', 'expense', 600, '🍔 餐食', '必要')]};
const year = yearSummary(months, emptyFinance(), 2026);
const empty = yearSummary({}, emptyFinance(), 2026);

test('百分比文字：太小寫 <1%，不是數字當 0', () => {
  assert.deepEqual([0, 0.001, 0.256, 1, NaN].map(share), ['0%', '<1%', '26%', '100%', '0%']);
});

test('支出圓環：只畫有花錢的類別，編號固定跟著類別，起點接續', () => {
  const {total, slices} = expenseSlices(year.total.byCategory);
  assert.equal(total, 1000);
  assert.deepEqual(slices.map(s => [s.n, s.name, s.value, s.share, s.start]),
    [[1, '🍔 餐食', 900, 0.9, 0], [3, '🛍️ 消費', 100, 0.1, 0.9]]);
  assert.deepEqual(expenseSlices(empty.total.byCategory), {total: 0, slices: []});
  const odd = expenseSlices({[EXPENSE_CATEGORIES[0]]: -5, [EXPENSE_CATEGORIES[1]]: NaN, [EXPENSE_CATEGORIES[2]]: 1e12});
  assert.deepEqual([odd.total, odd.slices.length, odd.slices[0].share], [1e12, 1, 1]);
});

test('12 個月長條：共用同一把尺', () => {
  const bars = monthBars(year);
  assert.equal(bars.months.length, 12);
  assert.deepEqual(bars.months[0], {month: 1, income: 1000, expense: 400, saving: 0, recorded: true, incomeW: 1, expenseW: 0.4});
  assert.equal(bars.months[2].expenseW, 0.6);
  assert.equal(bars.empty, false);
  const none = monthBars(empty);
  assert.ok(none.empty && none.months.every(m => m.incomeW === 0 && m.expenseW === 0));
});

test('必要／想要', () => {
  assert.deepEqual(needWant(year.total).parts.map(p => [p.label, p.value, p.share]), [['必要', 900, 0.9], ['想要', 100, 0.1]]);
  assert.equal(needWant(empty.total).total, 0);
});

test('指標對照：用畫面顯示的位數判斷達標，沒資料不判斷', () => {
  const raw = {savingRate: 0.1999, needRatio: 0.51, wantRatio: null, insTaxRatio: 0.15, freedom: 16.61, emergencyMonths: 7, debtRatio: 0};
  const list = gauges(raw, indicatorRows(year, emptyFinance()));
  assert.deepEqual(list.map(g => g.status), ['good', 'high', 'none', 'good', 'good', 'above', 'good']);
  assert.equal(list[2].width, 0);
  assert.deepEqual([list[4].width, list[4].over], [1, true]);
  assert.deepEqual([list[5].from, list[5].to], [0.25, 0.5]);
  assert.equal(gauges({...raw, emergencyMonths: 0}, indicatorRows(year, emptyFinance()))[5].status, 'low');
  assert.ok(gauges(indicators(empty, emptyFinance()), indicatorRows(empty, emptyFinance())).every(g => g.status === 'none'));
});

test('資產負債：年末優先、沒填才用年初；淨值可以是負的', () => {
  const labels = [['fund', '基金'], ['car', '汽車']];
  const f = emptyFinance();
  assert.equal(balanceParts(f, labels).empty, true);
  f.assets.start.fund = 100;
  f.liabilities.start = [{kind: '信用貸款', remaining: 400}];
  const start = balanceParts(f, labels);
  assert.deepEqual([start.when, start.assetTotal, start.debtTotal, start.net, start.empty], ['start', 100, 400, -300, false]);
  assert.deepEqual([start.assets[0].width, start.debts[0].width], [0.25, 1]);
  f.savings.end = [{currency: '美元', amount: 10, rate: 30}];
  const end = balanceParts(f, labels);
  assert.deepEqual([end.when, end.assets], ['end', [{label: '存款（換算台幣）', value: 300, share: 1, width: 1}]]);
});

test('目標進度：沒填的不列，超過 100% 長條封頂', () => {
  const list = goalBars([{name: '旅遊', target: 100, saved: 250, monthly: 0}, {name: '退休金', target: 0, saved: 5, monthly: 0},
    {name: '子女教育', target: 0, saved: 0, monthly: 0}], [['退休金', '🏖️'], ['子女教育', '🎓'], ['旅遊', '✈️']]);
  assert.deepEqual(list.map(g => [g.name, g.rate, g.width]), [['退休金', null, 0], ['旅遊', 2.5, 1]]);
});

test('跨月提醒：只看已開通的客戶；一個人讀失敗不影響其他人', async () => {
  const data = {admin: {'2026-01': [1], '2026-02': [1]}, wait: {'2026-01': [1], '2026-02': [1]},
    one: {'2026-01': [1, 2], '2026-02': []}, two: {'2026-01': [1], '2026-02': [1]}};
  const store = {listMonths: async uid => { if (uid === 'bad') throw new Error('x'); return data[uid]; }};
  const m = (uid, status = 'approved') => ({uid, status});
  const others = [{...m('admin'), isAdmin: true}, m('wait', 'pending'), m('bad'), m('one')];
  assert.equal(await anyoneCrossedMonth(store, others), false);
  assert.equal(await anyoneCrossedMonth(store, [...others, m('two')]), true);
});

test('緊急預備金：跟畫面一樣用 toFixed(1) 判斷（6.05 顯示 6.0 個月，就是達標）', () => {
  const raw = {savingRate: null, needRatio: null, wantRatio: null, insTaxRatio: null, freedom: null, emergencyMonths: 6.05, debtRatio: null};
  const rows = indicatorRows(year, emptyFinance());
  assert.equal(6.05.toFixed(1), '6.0');
  assert.equal(gauges(raw, rows)[5].status, 'good');
});

test('每月長條：只有儲蓄投資的月份不算「沒有紀錄」', () => {
  const saved = yearSummary({'2026-02': [e('2026-02-05', 'expense', 3000, SAVING_CATEGORY, '儲蓄')]}, emptyFinance(), 2026);
  assert.equal(saved.months[1].saving, 3000);
  const bars = monthBars(saved);
  assert.equal(bars.empty, false);
  assert.deepEqual([bars.months[1].saving, bars.months[1].recorded], [3000, true]);
  assert.equal(bars.months[0].recorded, false);
  assert.equal(monthBars(year).months[0].recorded, true);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyFinance} from '../assets/calc.js';
import {quickValues, setQuickLiquid, setQuickDebt, QUICK_DEBT} from '../assets/health.js';

test('空白健檢：兩格都是 0、都可以填', () => {
  assert.deepEqual(quickValues(emptyFinance()),
    {liquid: 0, liquidFromDetail: false, debt: 0, debtFromDetail: false});
});

test('快速填的存款記在年末台幣，貸款記成一筆快速填寫', () => {
  const f = emptyFinance();
  setQuickLiquid(f, 300000);
  setQuickDebt(f, 12000);
  assert.deepEqual(f.savings.end, [{currency: '台幣', amount: 300000, rate: 1}]);
  assert.equal(f.liabilities.end[0].kind, QUICK_DEBT);
  assert.deepEqual(quickValues(f), {liquid: 300000, liquidFromDetail: false, debt: 12000, debtFromDetail: false});
  setQuickLiquid(f, 5);
  setQuickDebt(f, 7);
  assert.equal(f.savings.end.length, 1);
  assert.equal(f.liabilities.end.length, 1);
});

test('詳細版有填基金或外幣：快速存款改顯示總額、不給填', () => {
  const f = emptyFinance();
  setQuickLiquid(f, 100);
  f.assets.end.fund = 50;
  f.savings.end.push({currency: '美元', amount: 10, rate: 30});
  assert.deepEqual([quickValues(f).liquid, quickValues(f).liquidFromDetail], [450, true]);
});

test('詳細版有填貸款：快速那筆不重複算，直接拿掉', () => {
  const f = emptyFinance();
  setQuickDebt(f, 9000);
  f.liabilities.end.push({kind: '購車貸款', total: 0, remaining: 0, periodsLeft: 0, monthly: 5000, rate: 0, note: ''});
  assert.deepEqual([quickValues(f).debt, quickValues(f).debtFromDetail], [5000, true]);
  setQuickDebt(f, 5000);
  assert.deepEqual(f.liabilities.end.map(d => d.kind), ['購車貸款']);
});

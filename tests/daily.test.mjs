import test from 'node:test';
import assert from 'node:assert/strict';
import {groupByDay} from '../assets/record.js';

const e = (id, date, amount, kind = 'expense', category = '🍔 餐食') => ({id, date, amount, kind, category});

test('按天分組：新的在上面，同一天後記的在上面', () => {
  const days = groupByDay([e('a', '2026-12-01', 100), e('b', '2026-12-10', 50), e('c', '2026-12-10', 30)]);
  assert.deepEqual(days.map(d => d.date), ['2026-12-10', '2026-12-01']);
  assert.deepEqual(days[0].entries.map(x => x.id), ['c', 'b']);
});

test('每天小計：支出、收入、儲蓄分開', () => {
  const [day] = groupByDay([
    e('a', '2026-12-10', 100), e('b', '2026-12-10', 500, 'income', '💰 薪水'),
    e('c', '2026-12-10', 200, 'expense', '📈 儲蓄投資')]);
  assert.deepEqual([day.expense, day.income, day.saving], [100, 500, 200]);
});

test('沒有紀錄回空的', () => assert.deepEqual(groupByDay([]), []));

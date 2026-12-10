import test from 'node:test';
import assert from 'node:assert/strict';
import {taipeiDate, award, cityState, PARTS, STYLES} from '../assets/city.js';

// pick = s => [s.village, s.villageSize, s.housesDone, s.partsDone, s.nextPart]
const pick = s => [s.village, s.villageSize, s.housesDone, s.partsDone, s.nextPart];

test('台灣時間', () => assert.equal(taipeiDate(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01'));
test('一天最多一個、不要求連續', () => {
  assert.equal(award(['2026-12-01'],'2026-12-01').awarded, false);
  assert.deepEqual(award(['2026-12-01'],'2026-12-09').days, ['2026-12-01','2026-12-09']);
});
test('村落進度', () => {
  assert.deepEqual(pick(cityState(0)),   [1,24,0,0,'地基']);
  assert.deepEqual(pick(cityState(10)),  [1,24,1,3,'窗戶']);
  assert.deepEqual(pick(cityState(167)), [1,24,23,6,'煙囪']);
  assert.deepEqual(pick(cityState(168)), [2,36,0,0,'地基']);
  assert.deepEqual(pick(cityState(168+252)), [3,36,0,0,'地基']);
  assert.equal(cityState(28).specials, 1);
});
test('award 不修改輸入陣列', () => {
  const input = ['2026-12-01'];
  const r = award(input, '2026-12-09');
  assert.deepEqual(input, ['2026-12-01']);
  assert.notEqual(r.days, input);
});
test('特殊建築跨村落累計，每 4 棟一個', () => {
  assert.equal(cityState(168).specials, 6);                 // 第 1 村 24 棟 → 6
  assert.equal(cityState(168 + 7*3).specials, 6);           // 24 + 3 = 27 棟 → 6
  assert.equal(cityState(168 + 7*4).specials, 7);           // 24 + 4 = 28 棟 → 7
  assert.equal(cityState(168 + 252 + 7*4).specials, 16);    // 24 + 36 + 4 = 64 棟 → 16
});
test('常數', () => {
  assert.deepEqual(PARTS, ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪']);
  assert.deepEqual(STYLES, ['紅瓦屋','小木屋','咖啡屋']);
});

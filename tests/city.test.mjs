import test from 'node:test';
import assert from 'node:assert/strict';
import {taipeiDate, award, cityState, PARTS, VILLAGES, MAIN_HOUSES, villageLook, villageTitle,
  housesBefore, overview, islands, houseName, villageSizeOf} from '../assets/city.js';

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
  assert.deepEqual(VILLAGES.map(v => v.name), ['徽派山村','江南水鄉','雪山櫻花村']);
  assert.equal(MAIN_HOUSES, 96);
});

test('村莊風格：三種輪流，第 4 村起重新輪', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(v => villageLook(v).key), ['hui', 'jn', 'sk', 'hui', 'jn', 'sk', 'hui']);
  assert.equal(villageTitle(1), '第 1 村・徽派山村');
  assert.equal(villageTitle(4), '第 4 村・徽派山村');
});

test('之前村落的總棟數', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(housesBefore), [0, 24, 60, 96, 132]);
});

// [完工總棟數, 目標棟數, 目前第幾村, 村莊總數, 還鎖著幾座]
const ov = n => { const o = overview(n); return [o.done, o.goal, o.village, o.villages, o.locked]; };
test('總覽：前三村用 96 間、3 村；之後照實際算', () => {
  assert.deepEqual(ov(0),   [0, 96, 1, 3, 2]);
  assert.deepEqual(ov(10),  [1, 96, 1, 3, 2]);
  assert.deepEqual(ov(67),  [9, 96, 1, 3, 2]);
  assert.deepEqual(ov(167), [23, 96, 1, 3, 2]);
  assert.deepEqual(ov(168), [24, 96, 2, 3, 1]);
  assert.deepEqual(ov(420), [60, 96, 3, 3, 0]);
  assert.deepEqual(ov(671), [95, 96, 3, 3, 0]);
  assert.deepEqual(ov(672), [96, 132, 4, 4, 0]);
  assert.deepEqual(ov(700), [100, 132, 4, 4, 0]);
  assert.deepEqual(ov(672 + 252), [132, 168, 5, 5, 0]);
});

// 每座島：[第幾村, 狀態, 完工棟數, 總棟數]
const isl = n => islands(n).map(i => [i.village, i.status, i.housesDone, i.size]);
test('浮島：完工、施工中、鎖著；第 2、3 村一開始就看得到（鎖著）', () => {
  assert.deepEqual(isl(0),   [[1, 'now', 0, 24], [2, 'locked', 0, 36], [3, 'locked', 0, 36]]);
  assert.deepEqual(isl(167), [[1, 'now', 23, 24], [2, 'locked', 0, 36], [3, 'locked', 0, 36]]);
  assert.deepEqual(isl(168), [[1, 'done', 24, 24], [2, 'now', 0, 36], [3, 'locked', 0, 36]]);
  assert.deepEqual(isl(420), [[1, 'done', 24, 24], [2, 'done', 36, 36], [3, 'now', 0, 36]]);
  assert.deepEqual(isl(700), [[1, 'done', 24, 24], [2, 'done', 36, 36], [3, 'done', 36, 36], [4, 'now', 4, 36]]);
  assert.equal(islands(700)[3].partsDone, 0);
  assert.equal(islands(67)[0].partsDone, 4);
});

test('蓋很久也不會壞：第 30 村還算得出來', () => {
  const n = 168 + 252 * 28 + 7 * 5 + 3;
  const s = cityState(n);
  assert.deepEqual([s.village, s.housesDone, s.partsDone], [30, 5, 3]);
  assert.equal(overview(n).done, 24 + 36 * 28 + 5);
  assert.equal(islands(n).length, 30);
});

test('每間屋子都有名字：同一村不重複、數量剛好', () => {
  for (const village of [1, 2, 3, 4, 5, 6]) {
    const names = Array.from({length: villageSizeOf(village)}, (_, i) => houseName(village, i));
    assert.equal(new Set(names).size, villageSizeOf(village), `第 ${village} 村`);
    assert.ok(names.every(n => typeof n === 'string' && n.length >= 2 && n.length <= 5), `第 ${village} 村`);
  }
  assert.deepEqual(VILLAGES.map(v => v.names.length), [36, 36, 36]);
  assert.equal(houseName(1, 0), '茶行');
  assert.equal(houseName(4, 0), '茶行');   // 第 4 座島起循環
  // 前三村 96 間的名字也彼此不重複
  const all = [1, 2, 3].flatMap(v => Array.from({length: villageSizeOf(v)}, (_, i) => houseName(v, i)));
  assert.equal(new Set(all).size, 96);
});

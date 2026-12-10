import test from 'node:test';
import assert from 'node:assert/strict';
import {taipeiDate, award, cityState, PARTS, VILLAGES, MAIN_HOUSES, villageLook, villageTitle,
  housesBefore, overview, islands, houseName, villageSizeOf, sceneCount} from '../assets/city.js';

// pick = s => [s.village, s.villageSize, s.housesDone, s.partsDone, s.nextPart]
const pick = s => [s.village, s.villageSize, s.housesDone, s.partsDone, s.nextPart];

test('台灣時間', () => assert.equal(taipeiDate(Date.parse('2026-12-31T16:00:00Z')), '2027-01-01'));
test('一天最多一個、不要求連續', () => {
  assert.equal(award(['2026-12-01'],'2026-12-01').awarded, false);
  assert.deepEqual(award(['2026-12-01'],'2026-12-09').days, ['2026-12-01','2026-12-09']);
});
test('村落進度：固定一村 13 間＝91 天', () => {
  assert.deepEqual(pick(cityState(0)),   [1,13,0,0,'地基']);
  assert.deepEqual(pick(cityState(10)),  [1,13,1,3,'窗戶']);
  assert.deepEqual(pick(cityState(90)),  [1,13,12,6,'煙囪']);
  assert.deepEqual(pick(cityState(91)),  [2,13,0,0,'地基']);
  assert.deepEqual(pick(cityState(182)), [3,13,0,0,'地基']);
});
test('award 不修改輸入陣列', () => {
  const input = ['2026-12-01'];
  const r = award(input, '2026-12-09');
  assert.deepEqual(input, ['2026-12-01']);
  assert.notEqual(r.days, input);
});
test('風景隨棟數解鎖，第 13 間拿滿 8 樣', () => {
  const got = Array.from({length: 14}, (_, h) => sceneCount(1, h));
  assert.deepEqual(got, [0,0,1,1,2,3,3,4,4,5,6,6,7,8]);
});
test('常數', () => {
  assert.deepEqual(PARTS, ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪']);
  assert.equal(VILLAGES.length, 12);                       // 三年份，一季一村
  assert.equal(new Set(VILLAGES.map(v => v.key)).size, 12);
  assert.ok(new Set(VILLAGES.map(v => v.country)).size >= 10);
  assert.equal(MAIN_HOUSES, 156);
});

test('村莊風格：12 村輪完才重來', () => {
  assert.deepEqual([1, 2, 3, 12, 13].map(v => villageLook(v).key), ['hui', 'sk', 'gr', 'ch', 'hui']);
  assert.equal(villageTitle(1), '第 1 村・徽派山村');
  assert.equal(villageTitle(3), '第 3 村・愛琴海白屋');
});

test('之前村落的總棟數', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(housesBefore), [0, 13, 26, 39, 52]);
});

// [完工總棟數, 目標棟數, 目前第幾村, 村莊總數, 還鎖著幾座]
const ov = n => { const o = overview(n); return [o.done, o.goal, o.village, o.villages, o.locked]; };
test('總覽：以三年 156 間為目標，超過照實際', () => {
  assert.deepEqual(overview(0), {done: 0, goal: 156, village: 1, year: 1});
  assert.deepEqual(overview(91 * 4), {done: 52, goal: 156, village: 5, year: 2});
  assert.deepEqual(overview(91 * 12), {done: 156, goal: 169, village: 13, year: 4});
});

// 每座島：[第幾村, 狀態, 完工棟數, 總棟數]
const isl = n => islands(n).map(i => [i.village, i.status, i.housesDone, i.size]);
test('浮島：只露出下一村', () => {
  assert.deepEqual(isl(0), [[1, 'now', 0, 13], [2, 'locked', 0, 13]]);
  assert.deepEqual(isl(91), [[1, 'done', 13, 13], [2, 'now', 0, 13], [3, 'locked', 0, 13]]);
  assert.equal(islands(91 * 12 + 5).length, 14);
  assert.equal(islands(67)[0].partsDone, 4);
});

test('蓋很久也不會壞：第 30 村還算得出來', () => {
  const n = 91 * 29 + 7 * 5 + 3;
  const s = cityState(n);
  assert.deepEqual([s.village, s.housesDone, s.partsDone], [30, 5, 3]);
  assert.equal(overview(n).done, 13 * 29 + 5);
  assert.equal(islands(n).length, 31);
});

test('每間屋子都有名字：同一村不重複、數量剛好', () => {
  for (const village of [1, 2, 3, 4, 5, 6]) {
    const names = Array.from({length: villageSizeOf(village)}, (_, i) => houseName(village, i));
    assert.equal(new Set(names).size, villageSizeOf(village), `第 ${village} 村`);
    assert.ok(names.every(n => typeof n === 'string' && n.length >= 2 && n.length <= 5), `第 ${village} 村`);
  }
  assert.ok(VILLAGES.every(v => v.names.length >= 13));
  assert.equal(houseName(1, 0), '茶行');
  assert.notEqual(houseName(4, 0), houseName(1, 0)); // 同風格再輪到時換名字
  const all = Array.from({length: 12}, (_, v) => Array.from({length: 13}, (_, i) => houseName(v + 1, i))).flat();
  assert.ok(new Set(all).size > 130);
});

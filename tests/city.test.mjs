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
  assert.deepEqual(VILLAGES.map(v => v.name), ['徽派山村','江南水鄉','雪山櫻花村']);
  assert.equal(MAIN_HOUSES, 39);
});

test('村莊風格：三種輪流，第 4 村起重新輪', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(v => villageLook(v).key), ['hui', 'jn', 'sk', 'hui', 'jn', 'sk', 'hui']);
  assert.equal(villageTitle(1), '第 1 村・徽派山村');
  assert.equal(villageTitle(4), '第 4 村・徽派山村');
});

test('之前村落的總棟數', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(housesBefore), [0, 13, 26, 39, 52]);
});

// [完工總棟數, 目標棟數, 目前第幾村, 村莊總數, 還鎖著幾座]
const ov = n => { const o = overview(n); return [o.done, o.goal, o.village, o.villages, o.locked]; };
test('總覽：前三村用 39 間、3 村；之後照實際算', () => {
  assert.deepEqual(ov(0),   [0, 39, 1, 3, 2]);
  assert.deepEqual(ov(90),  [12, 39, 1, 3, 2]);
  assert.deepEqual(ov(91),  [13, 39, 2, 3, 1]);
  assert.deepEqual(ov(272), [38, 39, 3, 3, 0]);
  assert.deepEqual(ov(273), [39, 52, 4, 4, 0]);
  assert.deepEqual(ov(364), [52, 65, 5, 5, 0]);
});

// 每座島：[第幾村, 狀態, 完工棟數, 總棟數]
const isl = n => islands(n).map(i => [i.village, i.status, i.housesDone, i.size]);
test('浮島：完工、施工中、鎖著；第 2、3 村一開始就看得到（鎖著）', () => {
  assert.deepEqual(isl(0),   [[1, 'now', 0, 13], [2, 'locked', 0, 13], [3, 'locked', 0, 13]]);
  assert.deepEqual(isl(91),  [[1, 'done', 13, 13], [2, 'now', 0, 13], [3, 'locked', 0, 13]]);
  assert.deepEqual(isl(301), [[1, 'done', 13, 13], [2, 'done', 13, 13], [3, 'done', 13, 13], [4, 'now', 4, 13]]);
  assert.equal(islands(67)[0].partsDone, 4);
});

test('蓋很久也不會壞：第 30 村還算得出來', () => {
  const n = 91 * 29 + 7 * 5 + 3;
  const s = cityState(n);
  assert.deepEqual([s.village, s.housesDone, s.partsDone], [30, 5, 3]);
  assert.equal(overview(n).done, 13 * 29 + 5);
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
  assert.notEqual(houseName(4, 0), houseName(1, 0)); // 同風格再輪到時換名字
  // 前三村 39 間的名字也彼此不重複
  const all = [1, 2, 3].flatMap(v => Array.from({length: villageSizeOf(v)}, (_, i) => houseName(v, i)));
  assert.equal(new Set(all).size, 39);
});

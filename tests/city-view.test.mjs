import test from 'node:test';
import assert from 'node:assert/strict';
import {cityState, islands, PARTS} from '../assets/city.js';
import {celebrationKind, hudText, siteText} from '../assets/city-view.js';
import {houseSvg, skyMapSvg, skyMap, villageMap, houseVariant, SHAPES} from '../assets/art.js';

test('拿到建材後放哪一種慶祝', () => {
  const kind = n => celebrationKind(cityState(n));
  assert.deepEqual([1, 6, 7, 28, 90, 91, 98, 182, 273, 274].map(kind),
    ['part', 'part', 'house', 'house', 'part', 'village', 'house', 'village', 'village', 'part']);
});

test('屋子一件一件長出來（三種村莊風格都一樣）', () => {
  const drawn = svg => PARTS.filter(p => svg.includes(`class="part" data-part="${p}"`));
  for (const key of ['hui', 'jn', 'sk']) {
    for (let n = 0; n <= 7; n++) assert.deepEqual(drawn(houseSvg(key, n, {i: 7})).sort(), PARTS.slice(0, n).sort(), `${key} ${n}`);
    assert.match(houseSvg(key, 3, {ghost: true}), /class="ghost" data-part="窗戶"/);
    assert.match(houseSvg(key, 3, {fresh: true}), /class="part fresh" data-part="木樑"/);
  }
});

const map = n => skyMapSvg(islands(n));
const count = (text, part) => text.split(part).length - 1;

// 舊規則「第 1 村完成前不提第 2 村」已取消：第 2、3 村一開始就是霧裡的剪影＋鎖
test('還沒解鎖的村子：霧裡剪影＋鎖＋解鎖條件', () => {
  const m0 = map(0);
  assert.equal(count(m0, 'class="mist"'), 2);
  assert.ok(m0.includes('第 2 村・江南水鄉') && m0.includes('蓋完徽派山村 13 間就解鎖'));
  assert.ok(m0.includes('第 3 村・雪山櫻花村') && m0.includes('蓋完江南水鄉 13 間就解鎖'));
  const m91 = map(91);
  assert.equal(count(m91, 'class="mist"'), 1);
  assert.ok(m91.includes('13 間全部完工') && m91.includes('江南水鄉 0/13'));
  assert.equal(count(map(182), 'class="mist"'), 0);
});

test('三村都完工後：三座小島都完工，大島是第 4 座，繼續算', () => {
  const m = map(301);
  assert.equal(count(m, 'class="mist"'), 0);
  assert.equal(count(m, '全部完工'), 3);
  assert.ok(m.includes('徽派山村 4/13'));
  assert.ok(map(273 + 91 * 2).includes('還有 2 座完工浮島'));
});

test('施工中那間有標示', () => {
  assert.ok(map(67).includes('第10間 4/7'));
  assert.ok(map(0).includes('第1間 0/7'));
});

test('手機效能：地圖不用 filter，圖形數有上限', () => {
  for (const n of [0, 167, 420, 700]) {
    const m = map(n);
    assert.ok(!/filter/.test(m), `${n} 有 filter`);
    const nodes = (m.match(/<[a-z]/g) || []).length;
    assert.ok(nodes < 3000, `${n}：${nodes} 個圖形`);
  }
});

test('總覽文字照實際', () => {
  assert.deepEqual(hudText(67), {line: ['完工 9 / 39 間・', '村莊 1 / 3'], sub: ['下面還有 2 座浮島', '在霧裡']});
  assert.deepEqual(hudText(91), {line: ['完工 13 / 39 間・', '村莊 2 / 3'], sub: ['下面還有 1 座浮島', '在霧裡']});
  assert.deepEqual(hudText(182), {line: ['完工 26 / 39 間・', '村莊 3 / 3'], sub: ['最後一座浮島，', '加油！']});
  assert.deepEqual(hudText(301), {line: ['完工 43 / 52 間・', '第 4 座浮島'], sub: ['三座村莊都完工了，', '繼續蓋新浮島']});
});

test('工地卡文字', () => {
  assert.deepEqual(siteText(cityState(67)), {name: '油坊', head: ['第 1 村・徽派山村', '・第 10 間　4／7'], next: ['下一塊是「大門」，', '再記 3 天就完工']});
  assert.deepEqual(siteText(cityState(91)), {name: '酒樓', head: ['第 2 村・江南水鄉', '・第 1 間　0／7'], next: ['下一塊是「地基」，', '再記 7 天就完工']});
  assert.deepEqual(siteText(cityState(97)).next, ['下一塊是「煙囪」，', '再記 1 天就完工']);
});

test('每一間都不一樣：同村每個序號的外觀 SVG 都不同，屋型 × 招牌小物不重複', () => {
  for (const [key, size] of [['hui', 24], ['jn', 36], ['sk', 36], ['hui', 36]]) {
    const looks = Array.from({length: size}, (_, i) => houseSvg(key, 7, {i}));
    assert.equal(new Set(looks).size, size, key);
    const pairs = Array.from({length: size}, (_, i) => { const v = houseVariant(i); return `${v.shape}-${v.prop}`; });
    assert.equal(new Set(pairs).size, size, `${key} 輪廓組合`);
  }
  assert.equal(SHAPES.length, 6);
  // 每個屋型蓋到一半的樣子也不同（7 個建材照屋型長出來）
  for (let parts = 1; parts <= 6; parts++) {
    assert.equal(new Set(SHAPES.map((_, i) => houseSvg('jn', parts, {i}))).size, 6, `${parts} 個建材`);
  }
});

test('地圖上可以點的屋子：完工的＋施工中那間', () => {
  assert.deepEqual(skyMap(islands(67)).spots.map(s => s.i), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(skyMap(islands(67)).spots.at(-1).now, true);
  assert.equal(skyMap(islands(91)).spots.length, 1);
  const {spots, width, height} = skyMap(islands(90));
  assert.equal(spots.length, 13);
  assert.ok(spots.every(s => s.x - 39 >= 0 && s.x + 39 <= width && s.y < height));
});

test('每村風景不一樣，隨棟數解鎖，新村子重新蓋', () => {
  const names = n => [...map(n).matchAll(/data-feature="([^"]+)"/g)].map(m => m[1]);
  assert.equal(names(7).length, 0);
  assert.equal(names(14).length, 1);
  assert.equal(names(91).length, 0);
  const full = [0, 1, 2].map(v => villageMap({...islands(273)[v]}).markup);
  const sets = full.map(m => [...m.matchAll(/data-feature="([^"]+)"/g)].map(x => x[1]));
  assert.deepEqual(sets.map(s => s.length), [8, 8, 8]);
  assert.equal(new Set(sets.flat()).size, 24);
});

test('完工的村子可以點進去，裡面是全套風景', () => {
  const {doors} = skyMap(islands(182));
  assert.deepEqual(doors.map(d => d.island.village), [1, 2]);
  assert.equal(skyMap(islands(0)).doors.length, 0);
  for (const {island} of doors) {
    const view = villageMap(island);
    assert.equal(count(view.markup, 'data-feature='), 8);
    assert.equal(view.spots.length, island.size);
  }
});

test('剛拿到的風景才有動畫和種樹的小人', () => {
  const fresh = skyMap(islands(7 * 8), {fresh: 1}).markup;
  assert.ok(fresh.includes('class="pop"') && fresh.includes('class="planter"'));
  assert.ok(!map(7 * 8).includes('class="planter"'));
  assert.ok(skyMap(islands(7 * 4), {fresh: 0}).markup.includes('class="pour"'));
});

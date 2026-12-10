import test from 'node:test';
import assert from 'node:assert/strict';
import {cityState, PARTS} from '../assets/city.js';
import {celebrationKind, styleOf} from '../assets/city-view.js';
import {houseSvg} from '../assets/art.js';

test('拿到建材後放哪一種慶祝', () => {
  const kind = n => celebrationKind(cityState(n));
  assert.deepEqual([1, 6, 7, 28, 167, 168, 175].map(kind), ['part', 'part', 'house', 'house', 'part', 'village', 'house']);
});

test('屋子一件一件長出來，款式輪替', () => {
  const drawn = svg => PARTS.filter(p => svg.includes(`class="part" data-part="${p}"`));
  for (let n = 0; n <= 7; n++) assert.deepEqual(drawn(houseSvg(styleOf(0), n)).sort(), PARTS.slice(0, n).sort());
  assert.match(houseSvg(styleOf(0), 3, {ghost: true}), /class="ghost" data-part="窗戶"/);
  assert.match(houseSvg(styleOf(0), 3, {fresh: true}), /class="part fresh" data-part="木樑"/);
  assert.deepEqual([0, 1, 2, 3].map(styleOf), ['紅瓦屋', '小木屋', '咖啡屋', '紅瓦屋']);
});

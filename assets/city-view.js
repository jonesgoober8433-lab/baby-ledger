// 我的城市：進行中的屋子、村落地圖、特別建築、完工的村子，以及拿到建材時的蓋章畫面。
import {cityState, PARTS, STYLES} from './city.js';
import {h, phrases} from './dom.js';
import {houseSvg, partSvg, specialSvg, sceneSvg, workerSvg, stampSvg, SPECIALS} from './art.js';

const PER_HOUSE = PARTS.length;

/** 只接 art.js 用常數組出來的字串，別拿來放使用者資料 */
function art(markup, className) {
  const box = h('div', {class: className});
  box.innerHTML = markup;
  return box;
}

/** 第 n 棟（從 0 起，跨村累計）的款式 */
export const styleOf = n => STYLES[n % STYLES.length];

const sizeOf = village => cityState(housesBefore(village) * PER_HOUSE).villageSize;
function housesBefore(village) {
  let total = 0;
  for (let v = 1; v < village; v++) total += cityState(total * PER_HOUSE).villageSize;
  return total;
}

// 還在第一個村子時不編號，畫面上才不會暗示還有下一個
const villageName = (village, current) => current === 1 ? '寶寶村' : `第 ${village} 村`;

/** 剛拿到一個建材後，要放哪一種慶祝 */
export const celebrationKind = state =>
  state.partsDone ? 'part' : state.housesDone ? 'house' : 'village';

// ---------- 城市頁 ----------

function building(state, total) {
  const {village, villageSize, housesDone, partsDone, nextPart} = state;
  const style = styleOf(total);
  const steps = PARTS.map((name, i) => h('li',
    {class: i < partsDone ? 'done' : i === partsDone ? 'next' : null,
      'aria-label': `${name}${i < partsDone ? '：完成' : i === partsDone ? '：下一個' : ''}`},
    art(partSvg(i), 'step-icon'), h('span', null, name),
    i < partsDone && art(stampSvg(), 'step-stamp')));

  return h('section', {class: 'card build'},
    art(sceneSvg(village, {house: houseSvg(style, partsDone, {ghost: true}), worker: workerSvg()}), 'scene-box'),
    h('h2', null, ...phrases(`第 ${housesDone + 1} 間`, `・${style}`)),
    h('p', {class: 'note'}, ...phrases(`已蓋 ${partsDone}／${PER_HOUSE}，`, `本村共 ${villageSize} 間`)),
    h('ol', {class: 'steps-row'}, steps),
    h('p', {class: 'next-line'}, ...phrases('下一個建材：', nextPart)),
    h('p', {class: 'note'}, ...phrases('每天記一筆，', '寶寶就蓋 1 個章')));
}

function villageMap({village, villageSize, housesDone, partsDone}, before) {
  const plots = Array.from({length: villageSize}, (_, i) => {
    const style = styleOf(before + i);
    const [kind, parts, label] = i < housesDone ? ['done', PER_HOUSE, `${style}，完工`]
      : i === housesDone ? ['now', partsDone, `${style}，施工中`] : ['empty', 0, '空地'];
    return h('li', {class: `plot ${kind}`, 'aria-label': `第 ${i + 1} 間：${label}`},
      kind === 'empty' ? h('div', {class: 'plot-art'}) : art(houseSvg(style, parts, {ghost: true}), 'plot-art'),
      h('span', {class: 'plot-no'}, kind === 'now' ? '施工中' : String(i + 1)));
  });
  return h('section', {class: 'card'},
    h('h2', null, villageName(village, village)),
    h('p', {class: 'note'}, `完工 ${housesDone}／${villageSize} 間`),
    h('ol', {class: `plots village-${village === 1 ? 'meadow' : 'sea'}`}, plots));
}

function specials(count, totalHouses) {
  const kinds = SPECIALS.map(({name}, i) => {
    const owned = Math.ceil((count - i) / SPECIALS.length); // 依序輪流拿到
    return h('li', {class: owned > 0 ? 'special' : 'special locked'},
      art(specialSvg(i), 'plot-art'),
      h('span', null, owned > 0 ? name : '？？？'),
      h('small', null, owned > 0 ? `${owned} 棟` : '未解鎖'));
  });
  const left = 4 - totalHouses % 4;
  return h('section', {class: 'card'},
    h('h2', null, '特別建築'),
    h('p', {class: 'note'}, ...phrases(count ? `已有 ${count} 棟，` : '', `再蓋 ${left} 間屋子`, '就送 1 棟')),
    h('ul', {class: 'specials'}, kinds));
}

function pastVillages(current) {
  if (current === 1) return null;
  const rows = Array.from({length: current - 1}, (_, i) => current - 1 - i).map(village =>
    h('li', null,
      art(sceneSvg(village, {house: houseSvg(styleOf(housesBefore(village)), PER_HOUSE)}), 'past-art'),
      h('div', {class: 'past-text'},
        h('strong', null, villageName(village, current)),
        h('small', null, `${sizeOf(village)} 間全部完工`))));
  return h('section', {class: 'card'}, h('h2', null, '完工的村子'), h('ul', {class: 'past'}, rows));
}

/** count＝目前累積的建材數 */
export function renderCity(el, count) {
  const state = cityState(count);
  const before = housesBefore(state.village);
  const total = before + state.housesDone;
  el.replaceChildren(...[
    h('h1', null, '我的城市'),
    building(state, total),
    villageMap(state, before),
    specials(state.specials, total),
    pastVillages(state.village),
  ].filter(Boolean));
}

// ---------- 蓋章慶祝 ----------

let closeParty = null;

/** kind：'part'｜'house'｜'village'；state 是拿到建材「之後」的 cityState */
export function celebrate(kind, state) {
  closeParty?.();
  const total = housesBefore(state.village) + state.housesDone; // 完工棟數
  const finished = kind !== 'part';
  const style = styleOf(finished ? total - 1 : total);
  const parts = finished ? PER_HOUSE : state.partsDone;
  const gift = finished && total % 4 === 0 && SPECIALS[(state.specials - 1) % SPECIALS.length];

  const [title, ...lines] = kind === 'village'
    ? [`${villageName(state.village - 1, state.village)}完工！`,
      phrases(`${sizeOf(state.village - 1)} 間屋子`, '全部蓋好了'),
      phrases(`第 ${state.village} 村開張，`, '換新風景囉')]
    : kind === 'house'
      ? ['屋子完工！', phrases(`第 ${state.housesDone} 間`, `${style}蓋好了`)]
      : ['寶寶蓋章！', phrases('拿到 1 個建材：', PARTS[parts - 1])];

  const close = h('button', {type: 'button', class: 'btn'}, '收下');
  const box = h('div', {class: 'party-box'},
    h('div', {class: 'party-stage'},
      art(houseSvg(style, parts, {fresh: true}), 'party-house'),
      art(workerSvg(), 'party-worker'),
      art(stampSvg(), 'party-stamp')),
    h('h2', null, title),
    lines.map(line => h('p', null, ...line)),
    gift && h('div', {class: 'gift'}, art(specialSvg(SPECIALS.indexOf(gift)), 'plot-art'),
      h('p', null, ...phrases('加送特別建築：', gift.name))),
    close);
  const overlay = h('div', {class: `party ${kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title},
    finished && h('div', {class: 'confetti', 'aria-hidden': 'true'},
      Array.from({length: 24}, (_, i) => h('i', {style: `--x:${(i * 37) % 100}%;--d:${(i * 5 % 12) * .14}s`}))),
    box);

  // 點任何地方、按 Esc、換頁或過幾秒都會收掉
  const onKey = event => { if (event.key === 'Escape') done(); };
  const timer = setTimeout(() => done(), kind === 'part' ? 4000 : 8000);
  const done = () => {
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    closeParty = null;
  };
  closeParty = done;
  overlay.addEventListener('click', done);
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  close.focus({preventScroll: true});
}

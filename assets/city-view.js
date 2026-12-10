// 我的城市：天空浮島地圖（施工中的大島＋完工／霧裡的小島）、今天的工地、城市裝飾，以及拿到建材時的蓋章畫面。
import {cityState, islands, overview, housesBefore, villageLook, villageTitle, villageSizeOf, houseName, sceneCount, PARTS} from './city.js';
import {h, phrases} from './dom.js';
import {houseSvg, partSvg, decorSvg, workerSvg, stampSvg, siteSvg, skyMap, SPOT, islandSvg, ringSvg, villageMap, DECORS} from './art.js';

const PER_HOUSE = PARTS.length;

/** 只接 art.js 用常數與數字組出來的字串，別拿來放使用者資料 */
function art(markup, className) {
  const box = h('div', {class: className});
  box.innerHTML = markup;
  return box;
}

/** 剛拿到一個建材後，要放哪一種慶祝 */
export const celebrationKind = state =>
  state.partsDone ? 'part' : state.housesDone ? 'house' : 'village';

/** 地圖上方的總覽。前三村：完工 X / 96 間・村莊 Y / 3；之後照實際的總棟數與第幾座浮島 */
export function hudText(count) {
  const {done, goal, village, villages, locked} = overview(count);
  if (village > 3) return {line: [`完工 ${done} / ${goal} 間・`, `第 ${village} 座浮島`], sub: ['三座村莊都完工了，', '繼續蓋新浮島']};
  return {
    line: [`完工 ${done} / ${goal} 間・`, `村莊 ${village} / ${villages}`],
    sub: locked ? [`下面還有 ${locked} 座浮島`, '在霧裡'] : ['最後一座浮島，', '加油！'],
  };
}

/** 工地卡：正在蓋的屋子名字、標題列與「下一塊」那行 */
export function siteText({village, housesDone, partsDone, nextPart}) {
  return {
    name: houseName(village, housesDone),
    head: [villageTitle(village), `・第 ${housesDone + 1} 間　${partsDone}／${PER_HOUSE}`],
    next: [`下一塊是「${nextPart}」，`, `再記 ${PER_HOUSE - partsDone} 天就完工`],
  };
}

// ---------- 城市頁 ----------

/** 大島上的屋子：點一下（或用鍵盤）看名字。按鈕是透明的，疊在地圖上那間屋子的位置 */
function houseButtons(map, spots, village, partsDone) {
  const tip = h('p', {class: 'house-tip', role: 'status', hidden: true});
  let openSpot = null;
  const hide = () => { tip.hidden = true; openSpot?.setAttribute('aria-expanded', 'false'); openSpot = null; };
  const pct = (v, total) => `${(v / total * 100).toFixed(3)}%`;
  const buttons = spots.map(({i, x, y, now}) => {
    const name = houseName(village, i), state = now ? `施工中 ${partsDone}／${PER_HOUSE}` : '完工';
    const button = h('button', {type: 'button', class: 'house-spot', 'aria-expanded': 'false', 'aria-label': `第 ${i + 1} 間・${name}，${state}`,
      style: `left:${pct(x - SPOT.w / 2, map.width)};top:${pct(y - SPOT.up, map.height)};width:${pct(SPOT.w, map.width)};height:${pct(SPOT.h, map.height)}`});
    button.addEventListener('click', event => {
      event.stopPropagation();
      if (openSpot === button) return hide();
      hide();
      tip.replaceChildren(h('strong', null, name), h('small', null, ...phrases(`第 ${i + 1} 間・`, state)));
      tip.style.left = pct(Math.min(Math.max(x, 70), map.width - 70), map.width);
      tip.style.top = pct(y - SPOT.up, map.height);
      tip.hidden = false;
      openSpot = button;
      button.setAttribute('aria-expanded', 'true');
    });
    return button;
  });
  return {nodes: [...buttons, tip], hide};
}

/** 打開一座完工村子的大圖；點房子一樣可以看名字 */
function openVillage(island) {
  const map = villageMap(island);
  const spots = houseButtons(map, map.spots, island.village, 0);
  const box = h('div', {class: 'map-box'}, art(map.markup, 'map-art'), ...spots.nodes);
  box.addEventListener('click', spots.hide);
  const close = h('button', {type: 'button', class: 'btn'}, '✕ 關閉');
  const title = villageTitle(island.village);
  const overlay = h('div', {class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title},
    h('div', {class: 'viewer-head'}, h('h2', null, title), close), h('section', {class: 'sky'}, box));
  const onKey = event => { if (event.key === 'Escape') done(); };
  const done = () => { document.removeEventListener('keydown', onKey); removeEventListener('hashchange', done); overlay.remove(); };
  close.addEventListener('click', done);
  document.addEventListener('keydown', onKey);
  addEventListener('hashchange', done);
  document.body.append(overlay);
  close.focus({preventScroll: true});
}

/** 蓋滿的村子（不管在地圖上或清單裡）都從這裡點進去 */
const doneIsland = village => ({village, size: villageSizeOf(village), housesDone: villageSizeOf(village), partsDone: 0, status: 'done', ...villageLook(village)});

function skyMapSection(count, fresh) {
  const list = islands(count);
  const {line, sub} = hudText(count);
  const now = list.find(i => i.status === 'now');
  const said = list.map(i => i.status === 'done' ? `第 ${i.village} 村・${i.name}：${i.size} 間全部完工`
    : i.status === 'now' ? `第 ${i.village} 村・${i.name}：完工 ${i.housesDone}／${i.size} 間，第 ${i.housesDone + 1} 間蓋到 ${i.partsDone}／${PER_HOUSE}`
      : `第 ${i.village} 村・${i.name}：還在霧裡，沒解鎖`);
  const {done, goal} = overview(count);
  const map = skyMap(list, {fresh});
  const pct = (v, total) => `${(v / total * 100).toFixed(3)}%`;
  const doors = map.doors.map(({island, x, y, w, h: tall}) => {
    const door = h('button', {type: 'button', class: 'house-spot', 'aria-label': `打開${villageTitle(island.village)}`,
      style: `left:${pct(x, map.width)};top:${pct(y, map.height)};width:${pct(w, map.width)};height:${pct(tall, map.height)}`});
    door.addEventListener('click', () => openVillage(island));
    return door;
  });
  const spots = houseButtons(map, map.spots, now.village, now.partsDone);
  const box = h('div', {class: 'map-box', role: 'group', 'aria-label': `浮島地圖。${said.join('。')}。點屋子可以看名字`},
    art(map.markup, 'map-art'), ...spots.nodes, ...doors);
  box.addEventListener('click', spots.hide);
  box.addEventListener('keydown', event => { if (event.key === 'Escape') spots.hide(); });
  return h('section', {class: 'sky'},
    h('div', {class: 'hud'},
      art(ringSvg(done, goal), 'ring-box'),
      h('div', {class: 'hud-text'},
        h('p', {class: 'hud-line'}, ...phrases(...line)),
        h('p', {class: 'hud-sub'}, ...phrases(...sub)))),
    box);
}

function building(state) {
  const {village, partsDone, housesDone} = state;
  const {name, head, next} = siteText(state);
  const steps = PARTS.map((name, i) => h('li',
    {class: i < partsDone ? 'done' : i === partsDone ? 'next' : null,
      'aria-label': `${name}${i < partsDone ? '：完成' : i === partsDone ? '：下一個' : ''}`},
    art(partSvg(i), 'step-icon'), h('span', null, name),
    i < partsDone && art(stampSvg(), 'step-stamp')));
  return h('section', {class: 'card site'},
    h('div', {class: 'site-head'}, h('h2', null, '今天的工地'),
      h('p', {class: 'site-name'}, ...phrases('正在蓋：', name)), h('p', {class: 'note'}, ...phrases(...head))),
    art(siteSvg(villageLook(village).key, partsDone, housesDone), 'site-box'),
    h('ol', {class: 'steps-row'}, steps),
    h('p', {class: 'next-line'}, ...phrases(...next)),
    h('p', {class: 'note'}, ...phrases('每天記一筆，', '寶寶就蓋 1 個章')));
}

function decors({village, housesDone}, totalHouses) {
  // 之前蓋滿的村子都是全套，加上目前這村拿到的
  const now = sceneCount(village, housesDone), owned = i => village - 1 + (i < now ? 1 : 0);
  const total = DECORS.reduce((sum, _, i) => sum + owned(i), 0);
  const kinds = DECORS.map(({name}, i) => h('li', {class: owned(i) ? 'special' : 'special locked'},
    art(decorSvg(i), 'plot-art'),
    h('span', null, owned(i) ? name : '？？？'),
    h('small', null, owned(i) ? `${owned(i)} 處` : '未解鎖')));
  const left = 4 - totalHouses % 4;
  return h('section', {class: 'card'},
    h('h2', null, '城市裝飾'),
    h('p', {class: 'note'}, ...phrases(total ? `已有 ${total} 樣，` : '', `再蓋 ${left} 間屋子`, '就多 1 樣風景')),
    h('ul', {class: 'specials'}, kinds));
}

/** 地圖上只畫前三村的小島；第 4 座以後完工的浮島列在這裡 */
function moreVillages(current) {
  if (current <= 5) return current === 5 ? list([4]) : null;
  return list(Array.from({length: current - 4}, (_, i) => current - 1 - i));
  function list(villages) {
    return h('section', {class: 'card'}, h('h2', null, '完工的村子'),
      h('ul', {class: 'past'}, villages.map(v => {
        const open = h('button', {type: 'button', class: 'btn'}, '進去看');
        open.addEventListener('click', () => openVillage(doneIsland(v)));
        return h('li', null, h('strong', null, villageTitle(v)), open);
      })));
  }
}

/** 這支手機上次看到幾樣風景；比上次多就回傳新那樣的序號（播一次動畫），否則 null */
export function takeFresh(owner, count) {
  const {village, housesDone} = cityState(count);
  const n = sceneCount(village, housesDone), key = `ledger-scene:${owner}`, now = `${village}:${n}`;
  try {
    const [v, seen] = (localStorage.getItem(key) ?? `${village}:0`).split(':').map(Number);
    localStorage.setItem(key, now);
    return n > (v === village ? seen : 0) ? n - 1 : null;
  } catch { return null; }
}

/** count＝目前累積的建材數；fresh＝剛拿到的風景序號（有的話捲過去播動畫） */
export function renderCity(el, count, {fresh = null} = {}) {
  const state = cityState(count);
  const total = housesBefore(state.village) + state.housesDone;
  el.replaceChildren(...[
    h('h1', null, '我的城市'),
    skyMapSection(count, fresh),
    building(state),
    decors(state, total),
    moreVillages(state.village),
  ].filter(Boolean));
  if (fresh !== null) setTimeout(() => el.querySelector('.focus-spot')?.scrollIntoView({block: 'center', behavior: 'smooth'}), 60);
}

// ---------- 蓋章慶祝 ----------

let closeParty = null;

/** kind：'part'｜'house'｜'village'；state 是拿到建材「之後」的 cityState */
export function celebrate(kind, state) {
  closeParty?.();
  const total = housesBefore(state.village) + state.housesDone; // 完工棟數
  const finished = kind !== 'part';
  const gift = kind === 'house' && total % 4 === 0 && DECORS[sceneCount(state.village, state.housesDone) - 1];
  const look = villageLook(state.village);
  const doneVillage = state.village - 1;

  let title, lines, stage;
  if (kind === 'village') {
    const doneLook = villageLook(doneVillage);
    title = `${doneLook.name}完工！`;
    lines = [phrases(`${villageSizeOf(doneVillage)} 間屋子`, '全部蓋好了'), phrases(`${villageTitle(state.village)}`, '浮島解鎖囉')];
    stage = art(islandSvg({...doneLook, size: villageSizeOf(doneVillage)}), 'party-island');
  } else if (kind === 'house') {
    const name = houseName(state.village, state.housesDone - 1);
    title = `${name}開張！`;
    lines = [phrases(`${villageTitle(state.village)}`, `第 ${state.housesDone} 間蓋好了`)];
    stage = art(houseSvg(look.key, PER_HOUSE, {fresh: true, i: state.housesDone - 1}), 'party-house');
  } else {
    title = '寶寶蓋章！';
    lines = [phrases('拿到 1 個建材：', PARTS[state.partsDone - 1]),
      phrases(`第 ${state.housesDone + 1} 間・`, `${houseName(state.village, state.housesDone)}`, `蓋到 ${state.partsDone}／${PER_HOUSE}`)];
    stage = art(houseSvg(look.key, state.partsDone, {fresh: true, i: state.housesDone}), 'party-house');
  }

  const close = h('button', {type: 'button', class: 'btn'}, '收下');
  const box = h('div', {class: 'party-box'},
    h('div', {class: `party-stage ${kind === 'village' ? 'sky-stage' : ''}`},
      stage, art(workerSvg(), 'party-worker'), art(stampSvg(), 'party-stamp')),
    h('h2', null, title),
    lines.map(line => h('p', null, ...line)),
    gift && h('div', {class: 'gift'}, [0, 1, 2].map(() => art(workerSvg(), 'gift-worker')), art(decorSvg(DECORS.indexOf(gift)), 'plot-art'),
      h('p', null, ...phrases('寶寶們在蓋：', gift.name), '，到「我的城市」看')),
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

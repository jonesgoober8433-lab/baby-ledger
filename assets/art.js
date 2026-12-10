// 內嵌插圖：全部回傳 SVG 字串，只由程式裡的常數與數字組成（不放任何使用者資料），不碰 DOM。
// 畫風：Q 版、粗外框（地圖提案 C「三座天空浮島」）。天空、草地、霧等顏色走 style.css 的變數，深色模式會變成夜空。
// 效能：地圖上可能有上千個圖形，所以不用 filter／模糊；霧是用淡色剪影＋圓角雲朵疊出來的（不會有方形邊）。
import {PARTS, villageLook} from './city.js';

const O = '#4A3426'; // 外框色

const svg = (viewBox, body, cls = '') =>
  `<svg class="${cls}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

// 估文字寬度（中文 1 字寬、英數 0.6 字寬）
const tw = (text, size) => [...text].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? size : size * .6), 0);

// ---------- 小工具 ----------

const R = (x, y, w, h, r, fill, extra = '') => `<rect class="ol" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
/** 幾個圓疊成一團，外面一圈粗框（樹冠、花叢） */
const blob = (cs, fill, sw = 2.5) => cs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + sw}" fill="${O}"/>`).join('')
  + cs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
const CLOUD = 'M10 20a10 10 0 0 1 4-19a14 14 0 0 1 26 2a9 9 0 0 1 4 17z';
const cloud = (x, y, s = 1) => `<path class="cloud" transform="translate(${x} ${y}) scale(${s})" d="${CLOUD}" fill="var(--cloud)" stroke="${O}" stroke-width="${(2.5 / s).toFixed(2)}" stroke-opacity=".5"/>`;
const sakura = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v-18M0 -12l-7 -7M0 -14l6 -6" stroke="${O}" stroke-width="6" stroke-linecap="round"/><path d="M0 0v-18M0 -12l-7 -7M0 -14l6 -6" stroke="#8A5636" stroke-width="3" stroke-linecap="round"/>${blob([[0, -30, 12], [-12, -22, 9], [12, -22, 9], [-6, -38, 8], [8, -37, 8]], '#F7B9CB', 2.5)}<g fill="#FDE3EA"><circle cx="-6" cy="-32" r="2.5"/><circle cx="6" cy="-26" r="2.5"/><circle cx="-12" cy="-22" r="2"/><circle cx="9" cy="-38" r="2"/></g></g>`;
const rapeClump = (x, y) => `<path d="M${x - 3} ${y}q1-10-2-15M${x + 3} ${y}q0-9 3-15" stroke="#5E9A4A" stroke-width="2.5" fill="none"/>${blob([[x - 5, y - 17, 4], [x + 5, y - 18, 4.2], [x, y - 23, 3.8]], '#F7D23E', 1.8)}`;
const smoke = (x, y, cls) => `<g class="${cls}" fill="var(--smoke)" stroke="${O}" stroke-width="1.6"><circle cx="${x}" cy="${y}" r="4"/><circle cx="${x + 6}" cy="${y - 8}" r="5"/><circle cx="${x + 13}" cy="${y - 15}" r="3.6"/></g>`;
const padlock = (cx, cy) => `<g transform="translate(${cx} ${cy})"><path d="M-6 -3v-5a6 6 0 0 1 12 0v5" fill="none" stroke="${O}" stroke-width="3.2"/><rect x="-9.5" y="-4" width="19" height="15" rx="4.5" fill="#F2A93B" stroke="${O}" stroke-width="2.6"/><circle cx="0" cy="3" r="2" fill="${O}"/></g>`;
const checkBadge = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="11" fill="#7FBF6A" stroke="${O}" stroke-width="2.6"/><path d="M${cx - 5} ${cy}l3.5 4 6.5-8" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const sparks = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${[[-34, -18], [30, -26], [-20, -40], [36, 4], [-40, 8], [4, -50]].map(([dx, dy], i) =>
  `<path class="spark" style="animation-delay:${i * .07}s" transform="translate(${dx} ${dy})" d="M0 -8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z" fill="#F6C453" stroke="${O}" stroke-width="1.5"/>`).join('')}</g>`;
/** 把一張完整的 <svg> 放到另一張 SVG 的 (x, y)，寬高 width×height */
const place = (markup, x, y, width, height, cls = '') =>
  markup.replace('<svg class="', `<svg x="${x}" y="${y}" width="${width}" height="${height}" class="${cls} `);

// ---------- 屋子：三種風格 × 7 個部位（座標以地面中心為 0,0，往上是負的） ----------

const SKC = ['#4F8FD6', '#E2604E', '#4FAE84', '#F2A93B', '#9C6ADE', '#36AFC0']; // 雪山村彩色屋頂
const ART = {
  hui: { // 徽派：白牆、黑瓦、馬頭牆、油菜花
    parts: [
      () => R(-42, -13, 84, 11, 5, '#B5AEA2') + `<path d="M-20 -12v9M4 -12v9M26 -12v9" stroke="#8F887D" stroke-width="2"/>`,
      () => R(-33, -50, 66, 39, 6, '#FBF8F1') + `<path d="M-30.5 -19h61v6h-61z" fill="#DCD6CA"/>`,
      () => R(-37, -56, 74, 8, 3, '#7A5A44') + `<path d="M-31 -47h62" stroke="#CFC6B6" stroke-width="2"/>`,
      () => [-28, 17].map(x => R(x, -45, 11, 11, 2.5, '#3E434C') + `<path d="M${x + 5.5} -45v11M${x} -39.5h11" stroke="#E9E2D3" stroke-width="1.6"/>`).join(''),
      () => `<path class="ol" d="M-16 -33h32l-4 -7h-24z" fill="#3E434C"/>` + R(-10, -31, 20, 20, 2, '#3E434C') + `<path d="M0 -30v18" stroke="#7A818C" stroke-width="1.6"/><circle cx="-3" cy="-21" r="1.6" fill="#F6C453"/><circle cx="3" cy="-21" r="1.6" fill="#F6C453"/>`,
      () => {
        const gable = `<path class="ol" d="M-48 -50V-66H-40V-80H-30V-50Z" fill="#FBF8F1"/>` + R(-51, -70, 14, 5, 2, '#3E434C') + R(-43, -84, 16, 5, 2, '#3E434C');
        return `<path class="ol" d="M-40 -51Q0 -57 40 -51L29 -70H-29Z" fill="#3E434C"/><path d="M-20 -57v-9M-10 -58v-10M0 -58v-10M10 -58v-10M20 -57v-9" stroke="#646B76" stroke-width="2.4"/><path class="ol" d="M-33 -72H33" fill="none" style="stroke-width:6"/>${gable}<g transform="scale(-1 1)">${gable}</g>`;
      },
      () => R(10, -90, 10, 24, 2, '#A8A196') + R(8, -94, 14, 6, 2, '#3E434C'),
    ],
    deco: (v, full) => (full ? rapeClump(-47, -2) + (v % 2 ? rapeClump(47, -2) : '') : ''),
    smokeAt: [16, -100],
  },
  jn: { // 江南：木造二樓、翹屋簷、紅燈籠
    parts: [
      () => R(-44, -14, 88, 12, 4, '#CFC7B8') + `<path d="M-44 -8h88M-28 -14v6M-6 -14v6M16 -14v6M36 -14v6M-18 -8v6M6 -8v6M28 -8v6" stroke="#9E968A" stroke-width="1.6"/>`,
      () => `<rect x="-34" y="-52" width="68" height="41" rx="5" fill="#F7F2E8"/><path d="M-34 -47a5 5 0 0 1 5-5h58a5 5 0 0 1 5 5v13h-68z" fill="#A0703F"/><rect class="ol" x="-34" y="-52" width="68" height="41" rx="5" fill="none"/>`,
      () => R(-38, -37, 76, 6, 2.5, '#7A3E2A') + R(-37, -52, 6, 41, 2, '#7A3E2A') + R(31, -52, 6, 41, 2, '#7A3E2A'),
      () => [-23, 8].map(x => R(x, -50, 15, 11, 2, '#F6C97A') + `<path d="M${x + 5} -50v11M${x + 10} -50v11M${x} -44.5h15" stroke="#7A3E2A" stroke-width="1.6"/>`).join(''),
      () => R(-10, -30, 20, 19, 2, '#7A4A2C') + `<path d="M0 -30v19" stroke="${O}" stroke-width="2"/><circle cx="-3" cy="-20" r="1.5" fill="#F6C453"/><circle cx="3" cy="-20" r="1.5" fill="#F6C453"/>`,
      () => {
        const curl = `<path class="ol" d="M-40 -52Q-50 -52 -55 -62Q-46 -57 -34 -59Z" fill="#5E6670"/>`;
        return `${curl}<g transform="scale(-1 1)">${curl}</g><path class="ol" d="M-44 -51L-28 -74H28L44 -51Z" fill="#5E6670"/><path d="M-30 -56l8-14M-15 -55l4-16M0 -55v-16M15 -55l-4-16M30 -56l-8-14" stroke="#7D8590" stroke-width="2.2"/>`
          + R(-32, -80, 64, 7, 3, '#4B525B') + `<path class="ol" d="M-32 -77q-6 0-8-8M32 -77q6 0 8-8" fill="none"/>`;
      },
      () => R(12, -86, 9, 20, 2, '#B9B1A4') + R(10, -89, 13, 5, 2, '#4B525B'),
    ],
    deco: (v, full) => [-30, 30].map(x => `<path d="M${x} -51v5" stroke="${O}" stroke-width="1.6"/><ellipse class="ol" cx="${x}" cy="-40" rx="5.5" ry="6.5" fill="#E0412F" style="stroke-width:2"/><path d="M${x - 2} -33.5h4M${x - 2} -46.5h4" stroke="#F6C453" stroke-width="2.4"/>`).join('')
      + (full ? `<path class="ol" d="M-50 -2l2-9h10l2 9z" fill="#C0674E" style="stroke-width:2.5"/>${blob([[-43, -16, 5], [-48, -13, 4], [-38, -13, 4]], '#6FB35A', 2)}` : ''),
    smokeAt: [16, -96],
  },
  sk: { // 雪山櫻花：彩色屋頂積雪、櫻花
    parts: [
      () => R(-40, -13, 80, 11, 5, '#B8AFA3'),
      () => R(-31, -50, 62, 39, 6, '#F6E7CF') + `<path d="M-29 -40h58M-29 -30h58M-29 -20h58" stroke="#E2CBA6" stroke-width="2"/>`,
      () => R(-34, -54, 68, 7, 3, '#8A5636') + R(-33, -50, 5, 38, 2, '#8A5636') + R(28, -50, 5, 38, 2, '#8A5636'),
      () => [-25, 11].map(x => R(x, -45, 14, 13, 3, 'var(--glass)') + `<path d="M${x + 7} -45v13M${x} -38.5h14" stroke="#FFFFFF" stroke-width="1.8"/>` + R(x - 2, -32, 18, 4, 2, '#8A5636', 'style="stroke-width:2"') + `<circle cx="${x + 3}" cy="-33" r="2.2" fill="#F07C9A"/><circle cx="${x + 9}" cy="-33" r="2.2" fill="#F6C453"/>`).join(''),
      v => `<path class="ol" d="M-8 -11V-23a8 8 0 0 1 16 0v12z" fill="${SKC[(v + 2) % 6]}"/><circle cx="4" cy="-17" r="1.6" fill="#F6C453"/>`,
      v => `<path class="ol" d="M-46 -47L0 -87L46 -47Z" fill="${SKC[v % 6]}"/><path d="M-23 -67L0 -87L23 -67q-4 5-8 0q-3.5 5-7.5 0q-3.5 5-7.5 0q-3.5 5-7.5 0q-3.5 5-7.5 0q-4 5-8 0Z" fill="#FFFFFF" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/><circle class="ol" cx="0" cy="-58" r="5" fill="var(--glass)" style="stroke-width:2.5"/>`,
      () => R(17, -84, 10, 24, 2, '#C0674E') + `<path class="ol" d="M15 -83q7-7 14 0z" fill="#FFFFFF" style="stroke-width:2"/>`,
    ],
    deco: (v, full) => (full ? sakura(47, -2, .55) : ''),
    smokeAt: [22, -94],
  },
};
const LAYERS = [0, 1, 2, 3, 4, 6, 5]; // 煙囪畫在屋頂後面

const plot = () => `<ellipse cx="0" cy="-7" rx="40" ry="9" fill="var(--plot)" stroke="#A98C62" stroke-width="3" stroke-dasharray="7 6"/><path d="M-4 -8q-1-9-8-11M-4 -8q1-9 8-12" stroke="#5E9A4A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 -8v-18" stroke="${O}" stroke-width="6" stroke-linecap="round"/><path d="M26 -8v-18" stroke="#B9834F" stroke-width="3" stroke-linecap="round"/>${R(16, -35, 20, 12, 3, '#F3E2C4', 'style="stroke-width:2.5"')}`;
const scafPath = 'M-47 -4V-78M47 -4V-78M-49 -42H49M-49 -70H49';
const scaffold = () => `<path d="${scafPath}" stroke="${O}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="${scafPath}" stroke="#E0B275" stroke-width="3.6" stroke-linecap="round" fill="none"/>`;

/**
 * 一間屋子的圖形（不含 <svg>）。parts：已蓋好的建材數 0～7（0＝空地，1～6 有鷹架）。
 * ghost：下一個部位畫成虛影。fresh：剛拿到的部位會掉下來。v：第幾間（雪山村的屋頂顏色跟著變）。
 * full：畫完整裝飾（大圖用）；地圖上的小屋只畫必要的，圖形才不會太多。smokeCls：煙會不會飄
 */
function houseBody(key, parts, {ghost = false, fresh = false, v = 0, full = true, smokeCls = 'smoke'} = {}) {
  const look = ART[key] ?? ART.hui;
  let body = `<ellipse cx="0" cy="-4" rx="47" ry="8" fill="#000" opacity=".13"/>`;
  if (parts === 0) body += plot();
  else if (parts < PARTS.length) body += scaffold();
  body += LAYERS.map(i => {
    const state = i < parts ? (fresh && i === parts - 1 ? 'part fresh' : 'part') : ghost && i === parts ? 'ghost' : '';
    return state && `<g class="${state}" data-part="${PARTS[i]}">${look.parts[i](v)}</g>`;
  }).join('');
  if (parts === PARTS.length) body += `<g class="${fresh ? 'deco fresh' : 'deco'}">${smoke(...look.smokeAt, smokeCls)}${look.deco(v, full)}</g>`;
  return body;
}
const houseAt = (key, parts, x, y, s, v = 0) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${houseBody(key, parts, {full: false, smokeCls: 'smk', v})}</g>`;

/** 單獨一間屋子的 SVG（慶祝畫面用）。key：'hui'｜'jn'｜'sk' */
export function houseSvg(key, parts, {ghost = false, fresh = false, v = 0} = {}) {
  const shine = fresh && parts === PARTS.length ? sparks(0, -60, 1.3) : '';
  return svg('-60 -112 120 118', houseBody(key, parts, {ghost, fresh, v}) + shine, 'house');
}

// ---------- 7 個建材圖示 ----------

const ICONS = [
  `<path d="M4 20h24v7H4zM7 13h18v7H7z" fill="#B3A291"/><path d="M16 13v7M11 20v7M21 20v7" stroke="#8F7F70" stroke-width="1.5"/>`,
  `<g fill="#D2755A"><rect x="3" y="18" width="12" height="8" rx="2"/><rect x="17" y="18" width="12" height="8" rx="2"/><rect x="10" y="8" width="12" height="8" rx="2"/></g>`,
  `<g transform="rotate(-20 16 16)"><rect x="3" y="12" width="26" height="9" rx="3" fill="#B9834F"/><path d="M8 15h9M12 18h12" stroke="#7A5130" stroke-width="1.4"/></g>`,
  `<rect x="6" y="6" width="20" height="20" rx="4" fill="#A9D8EA" stroke="#A9773F" stroke-width="3"/><path d="M16 6v20M6 16h20" stroke="#A9773F" stroke-width="2"/>`,
  `<path d="M8 28V13a8 8 0 0 1 16 0v15z" fill="#8A5636"/><circle cx="20" cy="19" r="2" fill="#F6C453"/>`,
  `<path d="M3 24 16 7l13 17z" fill="#3E434C" stroke="#3E434C" stroke-width="3" stroke-linejoin="round"/><path d="M10 20h12" stroke="#8C93A0" stroke-width="2"/>`,
  `<rect x="10" y="12" width="12" height="16" fill="#A5654C"/><rect x="8" y="9" width="16" height="5" rx="1.5" fill="#7E4A37"/><circle cx="21" cy="4" r="3" fill="#C9BCAE"/>`,
];
export const partSvg = index => svg('0 0 32 32', ICONS[index], 'part-icon');

// ---------- 寶寶工人（粗外框） ----------

const WORKER = `
  <ellipse cx="40" cy="96" rx="24" ry="4" fill="#000" opacity=".14"/>
  <path d="M28 84v9h9v-9M43 84v9h9v-9" fill="#6E472A" stroke="${O}" stroke-width="2"/>
  <rect x="24" y="60" width="32" height="27" rx="13" fill="#F6C453" stroke="${O}" stroke-width="2.5"/>
  <path d="M30 68h20v17a10 8 0 0 1-20 0z" fill="#5F86A6"/><path d="M32 62v8M48 62v8" stroke="#5F86A6" stroke-width="4"/>
  <circle cx="22" cy="72" r="5.5" fill="#FFD9BC" stroke="${O}" stroke-width="2"/>
  <g class="arm"><path d="M54 68 66 58" stroke="${O}" stroke-width="11" stroke-linecap="round"/><path d="M54 68 66 58" stroke="#F6C453" stroke-width="7" stroke-linecap="round"/>
    <path d="M67 60V42" stroke="#8A5636" stroke-width="4" stroke-linecap="round"/><rect x="58" y="35" width="19" height="10" rx="3" fill="#9AA0A8" stroke="${O}" stroke-width="2"/>
    <circle cx="66" cy="58" r="5.5" fill="#FFD9BC" stroke="${O}" stroke-width="2"/></g>
  <circle cx="40" cy="42" r="23" fill="#FFD9BC" stroke="${O}" stroke-width="2.5"/>
  <path d="M15 33a25 25 0 0 1 50 0z" fill="#F2A93B" stroke="${O}" stroke-width="2.5"/><rect x="11" y="30" width="58" height="7" rx="3.5" fill="#E58F2A" stroke="${O}" stroke-width="2.5"/>
  <path d="M35 11h10v13H35z" fill="#FFD27A"/>
  <circle cx="31" cy="45" r="3" fill="${O}"/><circle cx="49" cy="45" r="3" fill="${O}"/>
  <circle cx="24" cy="52" r="4" fill="#F59C93" opacity=".75"/><circle cx="56" cy="52" r="4" fill="#F59C93" opacity=".75"/>
  <path d="M35 52q5 5 10 0" fill="none" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>`;
export const workerSvg = () => svg('0 0 80 100', WORKER, 'worker');

/** 紅色的寶寶章（寶寶臉印） */
export const stampSvg = () => svg('0 0 64 64', `
  <g fill="none" stroke="#C4453A" stroke-linecap="round">
    <circle cx="32" cy="32" r="29" stroke-width="4"/><circle cx="32" cy="32" r="23" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="M26 39q6 6 12 0M30 17q6-5 6 1" stroke-width="3"/>
  </g><circle cx="24" cy="30" r="3.2" fill="#C4453A"/><circle cx="40" cy="30" r="3.2" fill="#C4453A"/>`, 'stamp');

/** 工地卡的大圖：寶寶工人＋施工中的屋子（下一個部位是虛影） */
export function siteSvg(key, parts, v = 0) {
  return svg('-112 -104 224 112', houseBody(key, parts, {ghost: true, v}) + place(workerSvg(), -112, -70, 54, 68, 'site-worker'), 'site-art');
}

// ---------- 特別建築 ----------

const ground = '<rect x="12" y="104" width="96" height="8" rx="4" fill="#B3A291"/>';
export const SPECIALS = [
  {name: '麵包店', art: `${ground}<rect x="22" y="52" width="76" height="54" fill="#F7D9A8"/><path d="M18 54q4-24 42-24t42 24z" fill="#C97B3D"/>
    <path d="M20 54h80l2 10q-7 8-14 0q-7 8-14 0q-7 8-14 0q-7 8-14 0q-7 8-14 0q-7 8-14 0z" fill="#D9776A"/>
    <rect x="30" y="74" width="34" height="22" rx="4" fill="var(--glass)" stroke="#FFF8EC" stroke-width="3"/><path d="M72 106V76h18v30z" fill="#8A5636"/>
    <ellipse cx="47" cy="90" rx="13" ry="6" fill="#C98A47"/><path d="M41 87l3 5M47 86l3 5M53 87l2 4" stroke="#F7D9A8" stroke-width="2"/>`},
  {name: '公園', art: `<ellipse cx="60" cy="104" rx="52" ry="10" fill="#8FBF6F"/><path d="M36 102V70" stroke="#8A5636" stroke-width="8" stroke-linecap="round"/>
    <g fill="#6FA85C"><circle cx="36" cy="52" r="22"/><circle cx="23" cy="66" r="14"/><circle cx="51" cy="65" r="15"/></g>
    <g fill="#EE8F8F"><circle cx="29" cy="49" r="3"/><circle cx="45" cy="59" r="3"/><circle cx="40" cy="42" r="3"/></g>
    <path d="M66 86h38M66 93h38M70 86v18M100 86v18" stroke="#B9834F" stroke-width="5" stroke-linecap="round"/>`},
  {name: '學校', art: `${ground}<rect x="18" y="58" width="84" height="48" fill="#F2E3C6"/><rect x="43" y="34" width="34" height="72" fill="#F7EBD3"/>
    <path d="M39 36 60 17l21 19z" fill="#BC4B3C"/><path d="M14 60 24 47h19v13zM106 60 96 47H77v13z" fill="#BC4B3C"/>
    <circle cx="60" cy="48" r="9" fill="#FFF8EC" stroke="#7A5530" stroke-width="2"/><path d="M60 43v5h4" fill="none" stroke="#4A3426" stroke-width="1.8"/>
    <path d="M60 17V3" stroke="#7A5530" stroke-width="2"/><path d="M61 3h13l-3 4 3 4H61z" fill="#F2A93B"/>
    <g fill="var(--glass)"><rect x="24" y="68" width="13" height="14" rx="3"/><rect x="83" y="68" width="13" height="14" rx="3"/><rect x="48" y="64" width="9" height="12" rx="3"/><rect x="63" y="64" width="9" height="12" rx="3"/></g>
    <path d="M51 106V89a9 9 0 0 1 18 0v17z" fill="#8A5636"/>`},
  {name: '圖書館', art: `${ground}<rect x="20" y="52" width="80" height="54" fill="#E9D3B4"/><path d="M12 54 60 24l48 30z" fill="#7A8FA6"/>
    <path d="M44 44h10v-8H44zM55 44h6v-10h-6zM63 44h9v-7h-9z" fill="#FFF8EC"/><rect x="16" y="54" width="88" height="7" fill="#FFF8EC"/>
    <g fill="#FFF8EC"><rect x="26" y="61" width="8" height="43"/><rect x="43" y="61" width="8" height="43"/><rect x="69" y="61" width="8" height="43"/><rect x="86" y="61" width="8" height="43"/></g>
    <path d="M53 106V82a7 7 0 0 1 14 0v24z" fill="#8A5636"/>`},
];
export const specialSvg = index => svg('0 0 120 116', SPECIALS[index % SPECIALS.length].art, 'house');

// ---------- 浮島地圖（寬 390） ----------

/** 小島上的迷你屋：每間只有 4～5 個圖形。mist＝霧裡的剪影（只用淡色，不模糊） */
function miniHouse(key, x, y, s, v, mist) {
  const line = mist ? 'var(--mist-line)' : O, sw = mist ? 5 : 8;
  const c = mist
    ? {wall: 'var(--mist-house)', roof: 'var(--mist-roof)', wood: 'var(--mist-roof)', door: 'var(--mist-roof)', snow: 'var(--mist-house)', dot: 'var(--mist-roof)'}
    : {wall: key === 'sk' ? '#F6E7CF' : '#FBF8F1', roof: key === 'sk' ? SKC[v % 6] : key === 'jn' ? '#5E6670' : '#3E434C', wood: '#A0703F', door: '#7A4A2C', snow: '#FFFFFF', dot: '#E0412F'};
  const st = `stroke="${line}" stroke-width="${sw}" stroke-linejoin="round"`;
  let b;
  if (key === 'hui') {
    b = `<path d="M-34 0V-46H34V0Z" fill="${c.wall}" ${st}/><path d="M-42 -44L-30 -62H30L42 -44Z" fill="${c.roof}" ${st}/>`
      + `<path d="M-46 -46V-74H-30V-46ZM46 -46V-74H30V-46Z" fill="${c.wall}" ${st}/><path d="M-10 0V-22H10V0Z" fill="${c.roof}"/>`;
  } else if (key === 'jn') {
    b = `<path d="M-34 0V-48H34V0Z" fill="${c.wall}" ${st}/><path d="M-34 -48H34V-28H-34Z" fill="${c.wood}"/>`
      + `<path d="M-50 -44Q-40 -48 -30 -68H30Q40 -48 50 -44Z" fill="${c.roof}" ${st}/><circle cx="-24" cy="-20" r="7" fill="${c.dot}"/><path d="M-9 0V-20H9V0Z" fill="${c.door}"/>`;
  } else {
    b = `<path d="M-30 0V-44H30V0Z" fill="${c.wall}" ${st}/><path d="M-44 -40L0 -84L44 -40Z" fill="${c.roof}" ${st}/>`
      + `<path d="M-20 -64L0 -84L20 -64Q10 -58 0 -64Q-10 -58 -20 -64Z" fill="${c.snow}"/><path d="M-8 0V-20H8V0Z" fill="${c.door}"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
}

/** 雪山：三角形＋山頂積雪，不用 clipPath，深淺色都靠變數 */
const mountains = peaks => peaks.map(([x, y, w, base]) => {
  const sy = y + (base - y) * .38, sw = w * .38, step = sw * 2 / 3;
  return `<path d="M${x - w} ${base}L${x} ${y}L${x + w} ${base}Z" fill="var(--mountain)" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M${x - sw} ${sy}L${x} ${y}L${x + sw} ${sy}q${-step / 2} 7 ${-step} 0q${-step / 2} 7 ${-step} 0q${-step / 2} 7 ${-step} 0Z" fill="var(--snow)" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/>`;
}).join('');

function archBridge(cx, wy, w) {
  const l = cx - w / 2, r = cx + w / 2, a = w * .33;
  return `<path d="M${l} ${wy}L${l + 4} ${wy - w * .37}Q${cx} ${wy - w * .76} ${r - 4} ${wy - w * .37}L${r} ${wy}H${cx + a}A${a} ${a} 0 0 0 ${cx - a} ${wy}Z" fill="#DDD6C8" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`;
}

function lanterns(x0, y0, cx, cy, x1, y1, n) {
  let g = `<path d="M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}" fill="none" stroke="${O}" stroke-width="1.6"/>`;
  for (let i = 1; i < n; i++) {
    const t = i / n, x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    g += `<ellipse cx="${x.toFixed(1)}" cy="${(y + 6).toFixed(1)}" rx="4.5" ry="5.5" fill="#E0412F" stroke="${O}" stroke-width="1.6"/>`;
  }
  return g;
}

/** 標籤：鎖或完工勾勾＋標題＋小字，夾在畫面內 */
function chip(cx, cy, icon, title, sub) {
  const w = Math.max(tw(title, 15), tw(sub, 12)) + 58, h = 50;
  const x = Math.min(Math.max(cx - w / 2, 6), 384 - w);
  return `<g transform="translate(${x.toFixed(1)} ${cy - h / 2})"><rect width="${w.toFixed(1)}" height="${h}" rx="16" fill="var(--card)" stroke="var(--ink)" stroke-width="2.8"/>`
    + `${icon === 'lock' ? padlock(25, 24) : checkBadge(25, 25)}<text x="46" y="21" font-size="15" font-weight="800" fill="var(--ink)">${title}</text>`
    + `<text x="46" y="39" font-size="12" font-weight="600" fill="var(--muted)">${sub}</text></g>`;
}

function bubble(x, y, text) {
  const w = tw(text, 12) + 20;
  return `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-27" width="${w}" height="22" rx="11" fill="#F2A93B" stroke="${O}" stroke-width="2.5"/><path d="M-5 -6.5 0 1 5 -6.5" fill="#F2A93B" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-5 -7.5h10" stroke="#F2A93B" stroke-width="3"/><text x="0" y="-11.5" text-anchor="middle" font-size="12" font-weight="800" fill="${O}">${text}</text></g>`;
}

const rope = d => `<path d="${d}" fill="none" stroke="${O}" stroke-width="5"/><path d="${d}" fill="none" stroke="#C99A62" stroke-width="2.5" stroke-dasharray="7 5"/>`;

const COLS = 6, ROW = 46, CANAL = 26;
const rowY = (key, top, r) => top + 60 + r * ROW + (key === 'jn' && r >= 3 ? CANAL : 0);

/** 大浮島：目前在蓋的村子。T＝草地頂端的 y；回傳 [圖形, 草地底的 y] */
function mainIsland(island, T) {
  const {key, size, housesDone, partsDone, name} = island;
  const B = rowY(key, T, Math.ceil(size / COLS) - 1) + 40;
  const d = B - 404; // 跟提案稿（島底 404）的位移
  let g = '';
  if (key === 'sk') g += mountains([[96, T - 52, 62, T + 40], [190, T - 66, 70, T + 40], [292, T - 48, 64, T + 40]]);
  // 島底的岩石、藤蔓、瀑布，再來是土邊、草地
  g += `<path d="M34 ${410 + d}Q58 ${470 + d} 118 ${500 + d}L148 ${546 + d}L172 ${522 + d}L195 ${590 + d}L218 ${524 + d}L242 ${548 + d}L270 ${498 + d}Q332 ${470 + d} 356 ${410 + d}Z" fill="var(--rock)" stroke="${O}" stroke-width="3.5" stroke-linejoin="round"/>`
    + `<path d="M70 ${450 + d}Q130 ${470 + d} 190 ${462 + d}M110 ${490 + d}Q170 ${500 + d} 260 ${486 + d}" fill="none" stroke="var(--rock-line)" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M88 ${470 + d}q-6 20 2 34M300 ${466 + d}q8 16 0 30" fill="none" stroke="#6FA85C" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M318 ${400 + d}h18v170h-18z" fill="url(#fall)"/><path d="M322 ${404 + d}v150M330 ${404 + d}v130" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="8 10"/>`
    + `<path d="M24 ${B - 32}Q28 ${B - 2} 90 ${B}H300Q362 ${B - 2} 366 ${B - 32}V${B - 8}Q362 ${B + 24} 300 ${B + 26}H90Q28 ${B + 24} 24 ${B - 8}Z" fill="var(--rim)" stroke="${O}" stroke-width="3.5"/>`
    + `<path d="M24 ${T + 56}Q30 ${T + 6} 120 ${T}H270Q360 ${T + 6} 366 ${T + 56}V${B - 32}Q362 ${B - 2} 300 ${B}H90Q28 ${B - 2} 24 ${B - 32}Z" fill="var(--grass-${key})" stroke="${O}" stroke-width="3.5"/>`
    + `<path d="M40 ${T + 70}Q40 ${T + 30} 120 ${T + 24}H160" fill="none" stroke="var(--grass-shine)" stroke-width="5" stroke-linecap="round"/>`;
  // 各村的招牌風景
  if (key === 'hui') g += rapeClump(36, B - 6) + rapeClump(354, B - 6) + rapeClump(195, B - 4);
  if (key === 'jn') {
    const wy = rowY(key, T, 2) + 14;
    g += `<path d="M25 ${wy}H365V${wy + CANAL - 4}H25Z" fill="var(--water)" stroke="${O}" stroke-width="2.5"/>`
      + `<path d="M50 ${wy + 11}q8-5 16 0t16 0M170 ${wy + 9}q8-5 16 0t16 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>`
      + archBridge(286, wy + CANAL - 4, 46) + lanterns(30, wy - 6, 120, wy + 6, 220, wy - 6, 6);
  }
  if (key === 'sk') g += sakura(40, B - 4, .6) + sakura(350, B - 4, .6) + sakura(196, B - 2, .45);
  // 屋子：完工、施工中、空地
  let marker = '';
  for (let i = 0; i < size; i++) {
    const x = 64 + (i % COLS) * 52, y = rowY(key, T, Math.floor(i / COLS));
    if (i < housesDone) g += houseAt(key, PARTS.length, x, y, .38, i);
    else if (i === housesDone) {
      g += `<ellipse class="pulse" cx="${x}" cy="${y - 3}" rx="24" ry="7" fill="none" stroke="#F2A93B" stroke-width="3"/>` + houseAt(key, partsDone, x, y, .38, i);
      marker = `<g class="bob">${place(workerSvg(), x + 2, y - 38, 29, 36)}</g>` + bubble(x, y - 38, `第${i + 1}間 ${partsDone}/7`);
    } else g += houseAt(key, 0, x, y, .38);
  }
  g += marker;
  // 旗子：村名＋進度
  const label = `${name} ${housesDone}/${size}`, fw = tw(label, 13) + 34;
  g += `<g transform="translate(30 ${T - 50})"><path d="M6 0v44" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M6 0v44" stroke="#9A6A43" stroke-width="2.5"/>`
    + `<path d="M8 2h${fw}l-10 12 10 12H8z" fill="#F2A93B" stroke="${O}" stroke-width="2.8" stroke-linejoin="round"/>`
    + `<text x="${8 + (fw - 10) / 2}" y="19" text-anchor="middle" font-size="13" font-weight="900" fill="${O}">${label}</text></g>`;
  return [g, B];
}

const SMALL_W = 182;
/** 小浮島的島身與迷你屋。mist＝霧裡的剪影。ox, oy＝草地左上角 */
function smallIslandBody({key, size}, ox, oy, mist) {
  const line = mist ? 'var(--mist-line)' : O;
  let g = '';
  if (key === 'sk') g += mist
    ? `<path d="M${ox + 10} ${oy + 30}L${ox + 50} ${oy - 34}L${ox + 74} ${oy - 8}L${ox + 104} ${oy - 50}L${ox + 136} ${oy - 4}L${ox + 156} ${oy - 26}L${ox + 176} ${oy + 30}Z" fill="var(--mist-roof)" stroke="${line}" stroke-width="2.5" stroke-linejoin="round"/>`
    : mountains([[ox + 50, oy - 34, 40, oy + 26], [ox + 104, oy - 50, 46, oy + 26], [ox + 152, oy - 26, 34, oy + 26]]);
  g += `<path d="M${ox + 10} ${oy + 136}Q${ox + 26} ${oy + 184} ${ox + 66} ${oy + 210}L${ox + 86} ${oy + 244}L${ox + 106} ${oy + 210}Q${ox + 156} ${oy + 184} ${ox + 172} ${oy + 136}Z" fill="${mist ? 'var(--mist-rock)' : 'var(--rock)'}" stroke="${line}" stroke-width="3.2" stroke-linejoin="round"/>`
    + `<path d="M${ox} ${oy + 124}V${oy + 134}Q${ox + 4} ${oy + 146} ${ox + 46} ${oy + 148}H${ox + 136}Q${ox + 178} ${oy + 146} ${ox + 182} ${oy + 134}V${oy + 124}Z" fill="${mist ? 'var(--mist-rock)' : 'var(--rim)'}" stroke="${line}" stroke-width="3"/>`
    + `<path d="M${ox} ${oy + 34}Q${ox + 4} ${oy + 4} ${ox + 56} ${oy}H${ox + 126}Q${ox + 178} ${oy + 4} ${ox + 182} ${oy + 34}V${oy + 124}Q${ox + 178} ${oy + 140} ${ox + 136} ${oy + 142}H${ox + 46}Q${ox + 4} ${oy + 140} ${ox} ${oy + 124}Z" fill="${mist ? 'var(--mist-grass)' : `var(--grass-${key})`}" stroke="${line}" stroke-width="3.2"/>`;
  if (key === 'jn') g += `<path d="M${ox + 2} ${oy + 64}H${ox + 180}V${oy + 76}H${ox + 2}Z" fill="${mist ? 'var(--mist-roof)' : 'var(--water)'}"/>`;
  const rows = Math.ceil(size / COLS), gap = rows > 4 ? 16 : 22;
  for (let i = 0; i < size; i++) {
    const r = Math.floor(i / COLS), c = i % COLS;
    const y = oy + 30 + r * gap + (key === 'jn' && r >= 3 ? 14 : 0);
    g += miniHouse(key, ox + 24 + c * 27 + (r % 2 ? 6 : 0), y, .19, i, mist);
  }
  if (!mist && key === 'hui') g += `<g fill="#F7D23E" stroke="${O}" stroke-width="1.5">${[16, 60, 120, 166].map(x => `<circle cx="${ox + x}" cy="${oy + 130}" r="4"/>`).join('')}</g>`;
  if (!mist && key === 'sk') g += sakura(ox + 10, oy + 132, .4) + sakura(ox + 172, oy + 128, .4);
  return g;
}

/** 小浮島：完工（清楚＋勾勾）或鎖著（霧裡剪影＋鎖） */
function smallIsland(island, ox, oy, lockHint) {
  const title = `第 ${island.village} 村・${island.name}`;
  if (island.status !== 'locked') return smallIslandBody(island, ox, oy, false) + chip(ox + SMALL_W / 2, oy + 178, 'done', title, `${island.size} 間全部完工`);
  // 霧：圓角雲朵疊在剪影上（沒有方形邊）
  let wisps = '';
  for (let i = 0; i < 7; i++) {
    const sc = 1.7 + (i % 3) * .4, cx = Math.min(ox - 14 + (i * 67) % 170, 386 - 44 * sc), cy = oy - 10 + (i * 53) % 170;
    wisps += `<path transform="translate(${cx.toFixed(1)} ${cy}) scale(${sc})" d="${CLOUD}" fill="var(--mist-wisp)"/>`;
  }
  return `<g class="mist">${smallIslandBody(island, ox, oy, true)}${wisps}</g>` + chip(ox + SMALL_W / 2, oy + 74, 'lock', title, lockHint);
}

const STARS = [[24, 20], [70, 44], [118, 14], [196, 28], [238, 54], [300, 62], [152, 50], [350, 24], [40, 300], [360, 340], [20, 620], [370, 700], [200, 120]];

/**
 * 整張浮島地圖。list＝city.js 的 islands(count)。
 * 前三村：大島＝施工中，另兩座是完工或霧裡的小島；三村都完工後，小島固定是前三村，大島是第 4 座以後。
 */
export function skyMapSvg(list) {
  const cur = list.find(i => i.status === 'now');
  const small = cur.village <= 3 ? list.slice(0, 3).filter(i => i !== cur) : list.slice(0, 3);
  const extra = cur.village - 1 - 3; // 前三村以外、已完工的浮島
  const [main, B] = mainIsland(cur, 166);
  const S0 = B + 172, step = small.length > 2 ? 225 : 200; // 三座小島時拉開一點，雪山才不會疊到上一座的標籤
  const hint = village => `蓋完${villageLook(village - 1).name} ${list[village - 2].size} 間就解鎖`;
  let art = '', ropes = '';
  small.forEach((island, i) => {
    const ox = i % 2 ? 194 : 14, oy = S0 + i * step;
    art += smallIsland(island, ox, oy, island.status === 'locked' ? hint(island.village) : '');
    ropes += rope(i === 0 ? `M42 ${B + 20}Q8 ${B + 96} ${ox + 26} ${oy + 20}`
      : i % 2 ? `M150 ${oy - 64}Q214 ${oy - 30} ${ox + 22} ${oy + 12}` : `M240 ${oy - 64}Q176 ${oy - 30} ${ox + 160} ${oy + 12}`);
  });
  let H = S0 + (small.length - 1) * step + 262, more = '';
  if (extra > 0) {
    more = chip(195, H - 8, 'done', `還有 ${extra} 座完工浮島`, '列在下面「完工的村子」');
    H += 36;
  }
  const decor = `<defs><linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6F2"/><stop offset="1" stop-color="#BFE6F2" stop-opacity="0"/></linearGradient></defs>`
    + `<g fill="var(--star)">${STARS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>`
    + cloud(300, 112, 1.1) + cloud(-10, 132, .9) + cloud(320, S0 - 40, .9) + cloud(14, H - 76, 1) + cloud(170, H - 44, .8);
  return svg(`0 0 390 ${H}`, decor + ropes + art + main + more, 'sky-map');
}

/** 完工慶祝用：一座完工的小浮島（含底下的岩石） */
export const islandSvg = island => svg('-6 -56 194 306', smallIslandBody(island, 0, 0, false), 'island-art');

/** 進度圈：中間是完工棟數、下面是目標 */
export function ringSvg(done, goal) {
  const r = 30, circ = 2 * Math.PI * r, part = goal ? Math.min(done / goal, 1) : 0;
  return svg('0 0 76 76', `<circle cx="38" cy="38" r="35" fill="var(--card)" stroke="var(--ink)" stroke-width="3"/>`
    + `<circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="8"/>`
    + (part > 0 ? `<circle cx="38" cy="38" r="${r}" fill="none" stroke="#F2A93B" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(circ * part).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 38 38)"/>` : '')
    + `<text x="38" y="40" text-anchor="middle" font-size="${done > 999 ? 15 : 20}" font-weight="900" fill="var(--ink)">${done}</text>`
    + `<text x="38" y="55" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--muted)">/ ${goal}</text>`, 'ring');
}

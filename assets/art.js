// 內嵌插圖：全部回傳 SVG 字串，只由程式裡的常數組成（不放任何使用者資料），不碰 DOM。
// 天空、地面等風景顏色走 style.css 的變數，深色模式會自動變成夜景。
import {PARTS, STYLES} from './city.js';

const svg = (viewBox, body, cls = '') =>
  `<svg class="${cls}" viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;

// ---------- 屋子：7 個部位 ----------

const LOOKS = {
  紅瓦屋: {wall: '#E3A07C', line: '#F6D2BC', beam: '#8A5636', door: '#7A4A2C', roof: '#BC4B3C', roofLine: '#D9776A'},
  小木屋: {wall: '#C08A55', line: '#93623A', beam: '#6E472A', door: '#5C3A22', roof: '#5E7F55', roofLine: '#84A577'},
  咖啡屋: {wall: '#F4E1C1', line: '#E4C697', beam: '#9A6A43', door: '#8A4F3D', roof: '#7A5530', roofLine: '#A9773F'},
};

const bricks = [70, 80, 90].map((y, row) => `M22 ${y}h76` + [34, 56, 78].map(x => `M${x + row % 2 * 11} ${y}v10`).join('')).join('');
const WALL_LINES = {紅瓦屋: bricks, 小木屋: 'M22 70h76M22 80h76M22 90h76', 咖啡屋: 'M35 63v39M48 63v39M72 63v39M85 63v39'};

const pane = x => `<rect x="${x}" y="70" width="17" height="17" rx="4" fill="var(--glass)" stroke="#FFF8EC" stroke-width="3"/>`
  + `<path d="M${x + 8.5} 70v17M${x} 78.5h17" stroke="#FFF8EC" stroke-width="1.6"/>`
  + `<rect x="${x - 2}" y="87" width="21" height="4" rx="2" fill="#8A5636"/>`
  + [3, 8.5, 14].map(dx => `<circle cx="${x + dx}" cy="87" r="2.2" fill="#EE8F8F"/>`).join('');

const ROOF = {
  紅瓦屋: c => `<path d="M12 62 60 23l48 39z" fill="${c.roof}" stroke="${c.roof}" stroke-width="5" stroke-linejoin="round"/>`
    + `<path d="M27 52q6 5 11 0t11 0t11 0t11 0t11 0t11 0M41 41q5 5 10 0t9 0t10 0t9 0" fill="none" stroke="${c.roofLine}" stroke-width="2"/>`,
  小木屋: c => `<path d="M11 62 60 20l49 42z" fill="${c.roof}" stroke="${c.roof}" stroke-width="6" stroke-linejoin="round"/>`
    + `<path d="M26 54h68M38 44h44M50 34h20" stroke="${c.roofLine}" stroke-width="2.5" stroke-linecap="round"/>`
    + `<circle cx="60" cy="49" r="5" fill="var(--glass)" stroke="#FFF8EC" stroke-width="2"/>`,
  咖啡屋: c => `<path d="M14 62Q18 29 60 27Q102 29 106 62Z" fill="${c.roof}" stroke="${c.roof}" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="M24 54Q32 36 60 34Q88 36 96 54" fill="none" stroke="${c.roofLine}" stroke-width="2.5" stroke-linecap="round"/>`
    + `<circle cx="60" cy="47" r="10" fill="#FFF8EC"/><path d="M54 44h10v4a5 5 0 0 1-10 0zM64 45q5 0 0 4" fill="#A9773F" stroke="#A9773F" stroke-width="1.2"/>`,
};

// 索引對應 PARTS：地基、磚塊、木樑、窗戶、大門、屋頂、煙囪
const PIECES = [
  () => `<rect x="15" y="101" width="90" height="11" rx="4" fill="#B3A291"/><path d="M33 101v11M52 101v11M72 101v11M90 101v11" stroke="#8F7F70" stroke-width="1.5"/>`,
  (c, style) => `<rect x="22" y="60" width="76" height="42" fill="${c.wall}"/><path d="${WALL_LINES[style]}" fill="none" stroke="${c.line}" stroke-width="1.5"/>`,
  c => `<path d="M20 58h80v7H20zM21 60h6v42h-6zM93 60h6v42h-6z" fill="${c.beam}"/>`,
  () => pane(31) + pane(72),
  (c, style) => `<path d="M51 102V82a9 9 0 0 1 18 0v20z" fill="${c.door}"/><circle cx="64" cy="89" r="2" fill="#F6C453"/>`
    + (style === '咖啡屋' ? `<path d="M46 68h28l3 7q-4 5-8.5 0q-4 5-8.5 0q-4 5-8.5 0q-4 5-8.5 0z" fill="#D9776A"/><path d="M55 68l-2 8M65 68l2 8" stroke="#FFF8EC" stroke-width="3"/>` : ''),
  (c, style) => ROOF[style](c),
  c => `<rect x="80" y="26" width="12" height="28" fill="#A5654C"/><rect x="77.5" y="23" width="17" height="6" rx="2" fill="#7E4A37"/>`
    + `<g class="smoke" fill="var(--smoke)"><circle cx="86" cy="17" r="4"/><circle cx="93" cy="9" r="5"/><circle cx="101" cy="5" r="3.5"/></g>`,
];
const LAYERS = [0, 1, 2, 3, 4, 6, 5]; // 煙囪畫在屋頂後面

/**
 * parts：已蓋好的建材數 0～7。
 * ghost：下一個部位畫成虛影。fresh：剛拿到的部位會掉下來。
 */
export function houseSvg(style, parts, {ghost = false, fresh = false} = {}) {
  const look = LOOKS[style] ?? LOOKS[STYLES[0]];
  return svg('0 0 120 116', LAYERS.map(i => {
    const state = i < parts ? (fresh && i === parts - 1 ? 'part fresh' : 'part') : ghost && i === parts ? 'ghost' : '';
    return state && `<g class="${state}" data-part="${PARTS[i]}">${PIECES[i](look, style)}</g>`;
  }).join(''), 'house');
}

// ---------- 7 個建材圖示 ----------

const ICONS = [
  `<path d="M4 20h24v7H4zM7 13h18v7H7z" fill="#B3A291"/><path d="M16 13v7M11 20v7M21 20v7" stroke="#8F7F70" stroke-width="1.5"/>`,
  `<g fill="#D2755A"><rect x="3" y="18" width="12" height="8" rx="2"/><rect x="17" y="18" width="12" height="8" rx="2"/><rect x="10" y="8" width="12" height="8" rx="2"/></g>`,
  `<g transform="rotate(-20 16 16)"><rect x="3" y="12" width="26" height="9" rx="3" fill="#B9834F"/><path d="M8 15h9M12 18h12" stroke="#7A5130" stroke-width="1.4"/></g>`,
  `<rect x="6" y="6" width="20" height="20" rx="4" fill="#A9D8EA" stroke="#A9773F" stroke-width="3"/><path d="M16 6v20M6 16h20" stroke="#A9773F" stroke-width="2"/>`,
  `<path d="M8 28V13a8 8 0 0 1 16 0v15z" fill="#8A5636"/><circle cx="20" cy="19" r="2" fill="#F6C453"/>`,
  `<path d="M3 24 16 7l13 17z" fill="#BC4B3C" stroke="#BC4B3C" stroke-width="3" stroke-linejoin="round"/><path d="M10 20h12" stroke="#E79A8F" stroke-width="2"/>`,
  `<rect x="10" y="12" width="12" height="16" fill="#A5654C"/><rect x="8" y="9" width="16" height="5" rx="1.5" fill="#7E4A37"/><circle cx="21" cy="4" r="3" fill="#C9BCAE"/>`,
];
export const partSvg = index => svg('0 0 32 32', ICONS[index], 'part-icon');

// ---------- 寶寶工人 ----------

export const workerSvg = () => svg('0 0 80 100', `
  <ellipse cx="40" cy="96" rx="24" ry="4" fill="#000" opacity=".14"/>
  <path d="M28 84v9h9v-9M43 84v9h9v-9" fill="#6E472A"/>
  <rect x="24" y="60" width="32" height="27" rx="13" fill="#F6C453"/>
  <path d="M30 68h20v17a10 8 0 0 1-20 0z" fill="#5F86A6"/><path d="M32 62v8M48 62v8" stroke="#5F86A6" stroke-width="4"/>
  <circle cx="22" cy="72" r="5.5" fill="#FFD9BC"/>
  <g class="arm"><path d="M54 68 66 58" stroke="#F6C453" stroke-width="8" stroke-linecap="round"/>
    <path d="M67 60V42" stroke="#8A5636" stroke-width="4" stroke-linecap="round"/><rect x="58" y="35" width="19" height="10" rx="3" fill="#9AA0A8"/>
    <circle cx="66" cy="58" r="5.5" fill="#FFD9BC"/></g>
  <circle cx="40" cy="42" r="23" fill="#FFD9BC"/>
  <path d="M15 33a25 25 0 0 1 50 0z" fill="#F2A93B"/><rect x="11" y="30" width="58" height="7" rx="3.5" fill="#E58F2A"/>
  <path d="M35 10h10v14H35z" fill="#FFD27A"/>
  <circle cx="31" cy="45" r="3" fill="#4A3426"/><circle cx="49" cy="45" r="3" fill="#4A3426"/>
  <circle cx="24" cy="52" r="4" fill="#F59C93" opacity=".75"/><circle cx="56" cy="52" r="4" fill="#F59C93" opacity=".75"/>
  <path d="M35 52q5 5 10 0" fill="none" stroke="#4A3426" stroke-width="2.4" stroke-linecap="round"/>`, 'worker');

/** 紅色的寶寶章（寶寶臉印） */
export const stampSvg = () => svg('0 0 64 64', `
  <g fill="none" stroke="#C4453A" stroke-linecap="round">
    <circle cx="32" cy="32" r="29" stroke-width="4"/><circle cx="32" cy="32" r="23" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="M26 39q6 6 12 0M30 17q6-5 6 1" stroke-width="3"/>
  </g><circle cx="24" cy="30" r="3.2" fill="#C4453A"/><circle cx="40" cy="30" r="3.2" fill="#C4453A"/>`, 'stamp');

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

// ---------- 村落風景：寬 320 高 190 ----------

const cloud = (x, y, s) => `<path class="cloud" transform="translate(${x} ${y}) scale(${s})" d="M10 20a10 10 0 0 1 4-19a14 14 0 0 1 26 2a9 9 0 0 1 4 17z" fill="var(--cloud)"/>`;
const sky = `<rect width="320" height="190" fill="var(--sky)"/>
  <g fill="var(--star)">${[[24, 20], [70, 44], [118, 14], [196, 28], [238, 54], [300, 62], [152, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>
  <circle cx="276" cy="32" r="17" fill="var(--sun)"/>${cloud(30, 22, 1)}${cloud(190, 12, .7)}`;

const meadow = `<path d="M0 118Q60 72 130 112T320 100v90H0z" fill="var(--hill1)"/>
  <path d="M0 142Q90 108 180 136T320 128v62H0z" fill="var(--hill2)"/>
  <path d="M0 160q160-18 320 0v30H0z" fill="var(--ground)"/>
  <g fill="#EE8F8F"><circle cx="22" cy="176" r="3"/><circle cx="296" cy="172" r="3"/><circle cx="276" cy="183" r="3"/></g>
  <g fill="#F6C453"><circle cx="46" cy="183" r="3"/><circle cx="306" cy="184" r="3"/></g>`;

const seaside = `<path d="M0 104h320v86H0z" fill="var(--sea)"/>
  <path d="M10 122q8-6 16 0t16 0M90 114q8-6 16 0t16 0M236 126q8-6 16 0t16 0" fill="none" stroke="var(--cloud)" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M8 112h38l-7 9H15z" fill="#8A5636"/><path d="M26 82v29H10zM29 90v21h13z" fill="#FFF8EC"/>
  <path d="M286 150l5-70h12l5 70z" fill="#FFF8EC"/><path d="M290 96h14l1 13h-16zM288 122h18l1 13h-20z" fill="#D9776A"/><path d="M288 80h18l-9-13z" fill="#7A5530"/>
  <path d="M0 156q80-20 160-4t160-6v44H0z" fill="var(--sand)"/>
  <g fill="#E8A08C"><circle cx="24" cy="178" r="4"/><circle cx="262" cy="182" r="3"/></g>`;

const place = (markup, x, y, width, height) => markup.replace('<svg ', `<svg x="${x}" y="${y}" width="${width}" height="${height}" `);

/** 第 1 村是丘陵，之後是海邊。house、worker 有給才畫上去 */
export function sceneSvg(village, {house = '', worker = ''} = {}) {
  return svg('0 0 320 190', sky + (village === 1 ? meadow : seaside)
    + (house && place(house, 112, 38, 150, 145))
    + (worker && place(worker, 36, 84, 76, 95)), 'scene');
}

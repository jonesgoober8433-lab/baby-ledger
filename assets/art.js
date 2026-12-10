// 內嵌插圖：全部回傳 SVG 字串，只由程式裡的常數與數字組成（不放任何使用者資料），不碰 DOM。
// 畫風：Q 版、粗外框（地圖提案 C「三座天空浮島」）。天空、草地、霧等顏色走 style.css 的變數，深色模式會變成夜空。
// 效能：地圖上可能有上千個圖形，所以不用 filter／模糊；霧是用淡色剪影＋圓角雲朵疊出來的（不會有方形邊）。
import {PARTS, villageLook, villageSizeOf, sceneCount} from './city.js';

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

// ---------- 屋子：每村共用牆色、屋瓦、屋簷，每一間的屋型、門窗、點綴色、招牌小物都不同 ----------
// 座標以地面中心為 0,0，往上是負的。依屋子序號 i 決定外觀（固定不變，不用亂數）。

const SKC = ['#4F8FD6', '#E2604E', '#4FAE84', '#F2A93B', '#9C6ADE', '#36AFC0']; // 雪山村彩色屋頂
const PALETTE = {
  hui: {wall: '#FBF8F1', shade: '#DCD6CA', tile: '#3E434C', tileLine: '#646B76', beam: '#7A5A44', base: '#B5AEA2', door: '#3E434C', pane: '#3E434C', bar: '#E9E2D3',
    accents: ['#C2473A', '#3F6FA8', '#4E8F5A', '#D9A33A', '#8A5A9E', '#2E8C8C']},
  jn: {wall: '#F7F2E8', shade: '#A0703F', tile: '#5E6670', tileLine: '#7D8590', beam: '#7A3E2A', base: '#CFC7B8', door: '#7A4A2C', pane: '#F6C97A', bar: '#7A3E2A',
    accents: ['#E0412F', '#3F6FA8', '#2F8F6A', '#E58F2A', '#A0479B', '#C9A227']},
  sk: {wall: '#F6E7CF', shade: '#E2CBA6', tile: '#FFFFFF', tileLine: '#E2CBA6', beam: '#8A5636', base: '#B8AFA3', door: '#8A5636', pane: 'var(--glass)', bar: '#FFFFFF',
    accents: SKC},
  gr: {roof: 'dome', wall: '#FFFFFF', shade: '#DCE6F0', tile: '#2E6FC4', tileLine: '#7FAEE6', beam: '#2E6FC4', base: '#C9C4BA', door: '#2E6FC4', pane: '#7FB8E8', bar: '#FFFFFF', accents: ['#2E6FC4', '#1F8FB8', '#2E6FC4', '#D8567A', '#2E6FC4', '#1F8FB8']},
  ma: {roof: 'flat', wall: '#D98A5B', shade: '#B96C43', tile: '#A85A36', tileLine: '#E7B48D', beam: '#7A3E2A', base: '#B07A52', door: '#1F7A78', pane: '#2E4A52', bar: '#F2D2A8', accents: ['#1F7A78', '#C2473A', '#D9A33A', '#6A4C93', '#1F7A78', '#C2473A']},
  nl: {roof: 'step', wall: '#B9533F', shade: '#98402F', tile: '#4B4E57', tileLine: '#F4EBDD', beam: '#F4EBDD', base: '#8F887D', door: '#2F5D46', pane: '#CFE3EC', bar: '#FFFFFF', accents: ['#2F5D46', '#E2862F', '#2E5E8C', '#7A2E3A', '#E2862F', '#2F5D46']},
  no: {roof: 'gable', wall: '#C0392F', shade: '#9E2C24', tile: '#333A45', tileLine: '#FFFFFF', beam: '#FFFFFF', base: '#6E5A4A', door: '#F4EBDD', pane: '#FFD879', bar: '#FFFFFF', accents: ['#1F4E79', '#E0A82E', '#2F6B4F', '#1F4E79', '#E0A82E', '#2F6B4F']},
  th: {roof: 'tier', wall: '#FFF3D6', shade: '#E8D2A0', tile: '#D9482F', tileLine: '#F6C453', beam: '#C9962A', base: '#C9A86A', door: '#8A2E22', pane: '#F6C453', bar: '#8A2E22', accents: ['#1F8F6A', '#D9482F', '#E58F2A', '#1F8F6A', '#A0347A', '#D9482F']},
  fr: {roof: 'hip', wall: '#EFD9AE', shade: '#D8BC88', tile: '#C4693F', tileLine: '#E39A72', beam: '#9A6A43', base: '#B5A58C', door: '#6F7FB5', pane: '#BFD4E4', bar: '#FFFFFF', accents: ['#7B5EA7', '#6F7FB5', '#5E8C6A', '#7B5EA7', '#C4693F', '#6F7FB5']},
  mx: {roof: 'flat', wall: '#F2A93B', shade: '#D88A1E', tile: '#E0457B', tileLine: '#FFE08A', beam: '#1F9E9A', base: '#B07A52', door: '#1F9E9A', pane: '#5B3A8E', bar: '#FFE08A', accents: ['#E0457B', '#1F9E9A', '#7B3FA0', '#E2503E', '#3A7BD5', '#4FAE57'],
    walls: ['#F2A93B', '#E0617F', '#4FB8B0', '#F4D35E', '#9C7AD0', '#EF7D57']},
  kr: {roof: 'hanok', wall: '#FBF4E4', shade: '#C9A97A', tile: '#3F4650', tileLine: '#8A93A0', beam: '#6E4528', base: '#9C948A', door: '#6E4528', pane: '#EFE3C4', bar: '#6E4528', accents: ['#B8362B', '#2F6B5F', '#2E4E8C', '#D9902F', '#B8362B', '#2F6B5F']},
  ch: {roof: 'chalet', wall: '#B9804F', shade: '#9A6537', tile: '#5B3A28', tileLine: '#8A5A3C', beam: '#F4EBDD', base: '#C9C4BA', door: '#5B3A28', pane: '#FFE3A0', bar: '#FFFFFF', accents: ['#D0342C', '#2F6B4F', '#D0342C', '#2E5E8C', '#D0342C', '#2F6B4F']},
};
/** 屋頂比較高的樣式：招牌與煙囪要跟著往上 */
const TALL = ['dome', 'step', 'gable', 'tier'];

/** 屋型：單層、兩層、帶院子、閣樓、寬屋、塔樓 */
export const SHAPES = ['單層', '兩層', '帶院子', '閣樓', '寬屋', '塔樓'];
const GEOM = [
  {cx: 0, hw: 33, h: 40, rh: 22},
  {cx: 0, hw: 31, h: 68, rh: 20, two: true},
  {cx: -14, hw: 28, h: 40, rh: 20, yard: [14, 54]},
  {cx: 0, hw: 30, h: 42, rh: 34, attic: true},
  {cx: 0, hw: 48, h: 34, rh: 18, wide: true},
  {cx: -12, hw: 28, h: 40, rh: 20, tower: {x: 30, hw: 12, h: 82}},
];
/** 招牌小物：旗幟、水井、大樹、酒桶、屋頂招牌、遮陽棚 */
const PROPS = ['banner', 'well', 'tree', 'barrels', 'roofSign', 'awning'];

/** 第 i 間（從 0 起）的外觀組合。屋型 × 招牌小物每村都不重複 */
export function houseVariant(i) {
  const row = Math.floor(i / 6);
  return {shape: i % 6, prop: row % 6, door: (i + row) % 4, win: (i + 2 * row) % 3, accent: (i * 5 + row) % 6};
}

function layout(key, i) {
  const V = houseVariant(i), G = GEOM[V.shape], base = PALETTE[key] ?? PALETTE.hui;
  const P = base.walls ? {...base, wall: base.walls[(i * 5 + 1) % base.walls.length]} : base;
  const x0 = G.cx - G.hw, x1 = G.cx + G.hw, wy = -11 - G.h;
  const roofTop = key === 'sk' || TALL.includes(P.roof) ? wy - G.rh - 14 : wy - G.rh;
  const right = G.tower ? G.tower.x + G.tower.hw + 4 : G.yard ? G.yard[1] + 4 : x1 + 8;
  const sideRight = !G.tower && !G.yard; // 樹、酒桶放右邊；右邊有塔樓或院子時放左邊
  const chimX = G.cx - G.hw * .45, chimTop = key === 'sk' ? wy - G.rh - 12 : TALL.includes(P.roof) ? wy - G.rh - 8 : roofTop - 4; // 雪山屋頂比較陡，煙囪要更高才露得出來
  return {V, G, P, key, i, x0, x1, wy, roofTop, chimX, chimTop, fx0: x0 - 8, fx1: right, accent: P.accents[V.accent], sideRight};
}

const pane = (L, x, y) => {
  const {P, V} = L;
  if (V.win === 1) return `<circle class="ol" cx="${x}" cy="${y}" r="6.5" fill="${P.pane}" style="stroke-width:3"/><path d="M${x - 6} ${y}h12M${x} ${y - 6}v12" stroke="${P.bar}" stroke-width="1.6"/>`;
  if (V.win === 2) return R(x - 5, y - 8, 10, 16, 2, P.pane, 'style="stroke-width:3"') + `<path d="M${x - 1.7} ${y - 8}v16M${x + 1.7} ${y - 8}v16" stroke="${P.bar}" stroke-width="1.4"/>`;
  return R(x - 6, y - 6, 12, 12, 2.5, P.pane, 'style="stroke-width:3"') + `<path d="M${x} ${y - 6}v12M${x - 6} ${y}h12" stroke="${P.bar}" stroke-width="1.6"/>`;
};

function windowSpots({G, x0, x1, wy}) {
  const {cx, hw, h} = G;
  if (G.two) return [[cx - hw * .55, wy + h * .24], [cx, wy + h * .24], [cx + hw * .55, wy + h * .24], [cx - hw * .66, -28], [cx + hw * .66, -28]];
  if (G.wide) return [-.76, -.42, .42, .76].map(k => [cx + hw * k, wy + h * .44]);
  return [[cx - hw * .6, wy + h * .44], [cx + hw * .6, wy + h * .44]];
}

function door({G, P, V, key, accent}) {
  const {cx} = G, fill = key === 'sk' ? accent : P.door;
  if (V.door === 1) return R(cx - 10, -32, 20, 21, 2, fill) + `<path d="M${cx} -31v19" stroke="${O}" stroke-width="2"/><circle cx="${cx - 3}" cy="-21" r="1.6" fill="#F6C453"/><circle cx="${cx + 3}" cy="-21" r="1.6" fill="#F6C453"/>`;
  if (V.door === 2) return `<path class="ol" d="M${cx - 11} -11A12 12 0 1 1 ${cx + 11} -11Z" fill="${fill}"/><circle cx="${cx + 5}" cy="-20" r="1.6" fill="#F6C453"/>`;
  if (V.door === 3) return R(cx - 14, -30, 28, 19, 2, '#5A4031') + `<path class="ol" d="M${cx - 14} -30h28v9l-4.7 2.5-4.7-2.5-4.6 2.5-4.7-2.5-4.6 2.5-4.7-2.5z" fill="${accent}" style="stroke-width:2.5"/>`;
  return `<path class="ol" d="M${cx - 9} -11V-27a9 9 0 0 1 18 0V-11Z" fill="${fill}"/><circle cx="${cx + 4}" cy="-19" r="1.6" fill="#F6C453"/>`;
}

const tri = (d, fill) => `<path class="ol" d="${d}" fill="${fill}"/>`;
const ROOFS = {
  // 希臘：平頂矮牆＋藍色圓頂
  dome: ({P, accent, x0, x1, cx, wy, rh}) => { const r = Math.min((x1 - x0) * .36, rh + 8);
    return R(x0 - 3, wy - 6, x1 - x0 + 6, 9, 3, P.wall) + tri(`M${cx - r} ${wy - 6}A${r} ${r} 0 0 1 ${cx + r} ${wy - 6}Z`, accent)
      + `<path d="M${cx} ${wy - 6 - r}v-9M${cx - 4} ${wy - 11 - r}h8" stroke="${O}" stroke-width="2.5"/>`; },
  // 摩洛哥、墨西哥：平屋頂＋垛口
  flat: ({P, accent, x0, x1, wy}) => { let teeth = '';
    for (let x = x0 - 3; x < x1 - 6; x += 13) teeth += R(x, wy - 15, 9, 10, 1.5, P.wall);
    return teeth + R(x0 - 6, wy - 7, x1 - x0 + 12, 10, 2, P.tile) + `<path d="M${x0 - 1} ${wy - 2}h${x1 - x0 + 2}" stroke="${accent}" stroke-width="3" stroke-dasharray="5 4"/>`; },
  // 荷蘭：階梯山牆
  step: ({P, x0, x1, cx, wy, rh}) => { const w = (x1 - x0) / 2, s = (rh + 14) / 3;
    return tri(`M${x0 - 2} ${wy + 2}V${wy - s}H${cx - w * .66}V${wy - s * 2}H${cx - w * .33}V${wy - s * 3}H${cx + w * .33}V${wy - s * 2}H${cx + w * .66}V${wy - s}H${x1 + 2}V${wy + 2}Z`, P.wall)
      + `<path d="M${cx - w * .33} ${wy - s * 3 + 2}h${w * .66}M${cx - w * .66} ${wy - s * 2 + 2}h${w * .33}M${cx + w * .33} ${wy - s * 2 + 2}h${w * .33}" stroke="${P.tileLine}" stroke-width="4"/>`
      + `<circle class="ol" cx="${cx}" cy="${wy - s * 1.3}" r="5.5" fill="${P.pane}"/>`; },
  // 挪威：白邊尖屋頂
  gable: ({P, accent, x0, x1, cx, wy, rh}) => tri(`M${x0 - 8} ${wy + 3}L${cx} ${wy - rh - 14}L${x1 + 8} ${wy + 3}Z`, P.tile)
    + `<path d="M${x0 - 3} ${wy - 1}L${cx} ${wy - rh - 9}L${x1 + 3} ${wy - 1}" fill="none" stroke="${P.tileLine}" stroke-width="4"/><circle class="ol" cx="${cx}" cy="${wy - rh * .45}" r="5" fill="${accent}"/>`,
  // 泰國：層層金邊尖頂
  tier: ({P, x0, x1, cx, wy, rh}) => { const w = (x1 - x0) / 2, h = (rh + 14) / 2.4;
    return [0, 1, 2].map(k => { const hw = w * (1 - k * .28) + 8, y = wy + 2 - k * h * .75;
      return tri(`M${cx - hw - 6} ${y - 7}Q${cx - hw + 2} ${y} ${cx - hw + 6} ${y}L${cx} ${y - h - 4}L${cx + hw - 6} ${y}Q${cx + hw - 2} ${y} ${cx + hw + 6} ${y - 7}L${cx + hw - 2} ${y + 2}H${cx - hw + 2}Z`, P.tile)
        + `<path d="M${cx - hw + 4} ${y}h${hw * 2 - 8}" stroke="${P.tileLine}" stroke-width="3"/>`; }).join('')
      + `<path d="M${cx} ${wy - rh - 14}v-14" stroke="#F6C453" stroke-width="4" stroke-linecap="round"/>`; },
  // 法國：紅陶瓦四坡頂
  hip: ({P, x0, x1, cx, wy, rh}) => tri(`M${x0 - 9} ${wy + 2}L${x0 + 12} ${wy - rh}H${x1 - 12}L${x1 + 9} ${wy + 2}Z`, P.tile)
    + `<path d="M${x0 - 2} ${wy - 5}H${x1 + 2}M${x0 + 5} ${wy - rh * .6}H${x1 - 5}" stroke="${P.tileLine}" stroke-width="3" stroke-dasharray="7 3"/>`
    + R(cx - 7, wy - rh * .75, 14, 12, 6, P.wall),
  // 韓國：大弧線黑瓦、兩端上揚
  hanok: ({P, x0, x1, cx, wy, rh}) => tri(`M${x0 - 17} ${wy - 9}Q${x0 - 4} ${wy + 3} ${x0 + 10} ${wy + 1}H${x1 - 10}Q${x1 + 4} ${wy + 3} ${x1 + 17} ${wy - 9}Q${x1 - 4} ${wy - 9} ${x1 - 8} ${wy - rh}Q${cx} ${wy - rh + 9} ${x0 + 8} ${wy - rh}Q${x0 + 4} ${wy - 9} ${x0 - 17} ${wy - 9}Z`, P.tile)
    + `<path d="M${x0 + 3} ${wy - 4}H${x1 - 3}" stroke="${P.tileLine}" stroke-width="4" stroke-dasharray="3 5"/>`,
  // 瑞士：寬屋簷木屋，簷下紅花
  chalet: ({P, accent, x0, x1, cx, wy, rh}) => tri(`M${x0 - 18} ${wy + 5}L${cx} ${wy - rh - 4}L${x1 + 18} ${wy + 5}L${x1 + 14} ${wy + 10}L${cx} ${wy - rh + 7}L${x0 - 14} ${wy + 10}Z`, P.tile)
    + tri(`M${x0} ${wy}L${cx} ${wy - rh + 8}L${x1} ${wy}Z`, P.shade) + `<circle class="ol" cx="${cx}" cy="${wy - rh * .35}" r="4.5" fill="${P.pane}"/>`
    + `<path d="M${x0 + 2} ${wy + 6}H${x1 - 2}" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 8"/>`,
};

/** 村子的屋頂語彙：徽派黑瓦＋馬頭牆、江南翹簷、雪山彩色斜頂積雪，其餘各國見 ROOFS */
function roofOver(L, x0, x1, wy, rh) {
  const {key, P, accent} = L, cx = (x0 + x1) / 2;
  if (P.roof) return ROOFS[P.roof]({P, accent, x0, x1, cx, wy, rh});
  if (key === 'jn') {
    const curl = `<path class="ol" d="M${x0 - 6} ${wy}Q${x0 - 16} ${wy} ${x0 - 21} ${wy - 10}Q${x0 - 12} ${wy - 5} ${x0} ${wy - 7}Z" fill="${P.tile}"/>`;
    return `${curl}<g transform="translate(${2 * cx} 0) scale(-1 1)">${curl}</g><path class="ol" d="M${x0 - 10} ${wy + 1}L${x0 + 4} ${wy - rh}H${x1 - 4}L${x1 + 10} ${wy + 1}Z" fill="${P.tile}"/>`
      + `<path d="M${x0 + 6} ${wy - 3}l5 ${-rh + 6}M${cx - (x1 - x0) * .15} ${wy - 3}v${-rh + 6}M${cx + (x1 - x0) * .15} ${wy - 3}v${-rh + 6}M${x1 - 6} ${wy - 3}l-5 ${-rh + 6}" stroke="${P.tileLine}" stroke-width="2.2"/>`
      + R(x0 + 2, wy - rh - 6, x1 - x0 - 4, 7, 3, '#4B525B') + `<path class="ol" d="M${x0 + 2} ${wy - rh - 3}q-6 0-8-8M${x1 - 2} ${wy - rh - 3}q6 0 8-8" fill="none"/>`;
  }
  if (key === 'sk') {
    const pk = wy - rh - 14, l = x0 - 12, r = x1 + 12, base = wy + 4, t = .42;
    const lx = cx - (cx - l) * t, rx = cx + (r - cx) * t, sy = pk + (base - pk) * t, n = 4, step = (rx - lx) / n;
    let scallop = '';
    for (let k = 0; k < n; k++) scallop += `q${(-step / 2).toFixed(1)} 5 ${(-step).toFixed(1)} 0`;
    return `<path class="ol" d="M${l} ${base}L${cx} ${pk}L${r} ${base}Z" fill="${accent}"/>`
      + `<path d="M${lx.toFixed(1)} ${sy.toFixed(1)}L${cx} ${pk}L${rx.toFixed(1)} ${sy.toFixed(1)}${scallop}Z" fill="#FFFFFF" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/>`;
  }
  const gable = `<path class="ol" d="M${x0 - 8} ${wy + 1}V${wy - rh * .55}H${x0}V${wy - rh - 10}H${x0 + 9}V${wy + 1}Z" fill="${P.wall}"/>`
    + R(x0 - 11, wy - rh * .55 - 4, 13, 5, 2, P.tile) + R(x0 - 3, wy - rh - 14, 15, 5, 2, P.tile);
  return `<path class="ol" d="M${x0 - 6} ${wy + 2}Q${cx} ${wy - 4} ${x1 + 6} ${wy + 2}L${x1 - 4} ${wy - rh}H${x0 + 4}Z" fill="${P.tile}"/>`
    + `<path d="M${cx - (x1 - x0) * .25} ${wy - 4}v${-rh + 6}M${cx} ${wy - 4}v${-rh + 6}M${cx + (x1 - x0) * .25} ${wy - 4}v${-rh + 6}" stroke="${P.tileLine}" stroke-width="2.4"/>`
    + `<path class="ol" d="M${x0 + 3} ${wy - rh - 1}H${x1 - 3}" fill="none" style="stroke-width:6"/>${gable}<g transform="translate(${2 * cx} 0) scale(-1 1)">${gable}</g>`;
}

/** 7 個部位，依屋型畫：地基、牆、木樑、窗、門、屋頂（含塔頂、院牆瓦、閣樓窗）、煙囪 */
const PIECES = [
  L => R(L.fx0, -13, L.fx1 - L.fx0, 11, 5, L.P.base) + `<path d="M${L.fx0 + 18} -12v9M${(L.fx0 + L.fx1) / 2} -12v9M${L.fx1 - 18} -12v9" stroke="#8F887D" stroke-width="2"/>`,
  L => {
    const {G, P, key, x0, wy} = L, w = 2 * G.hw;
    let g = '';
    if (G.yard) g += R(G.yard[0], -29, G.yard[1] - G.yard[0], 18, 3, P.wall) + `<path d="M${G.yard[0] + 14} -11v-12h10v12" fill="#5A4031"/>`;
    if (G.tower) g += R(G.tower.x - G.tower.hw, -11 - G.tower.h, 2 * G.tower.hw, G.tower.h, 4, P.wall);
    if (key === 'jn') {
      const band = G.two ? G.h / 2 : 13;
      g += `<rect x="${x0}" y="${wy}" width="${w}" height="${G.h + 2}" rx="5" fill="${P.wall}"/><path d="M${x0} ${wy + 5}a5 5 0 0 1 5-5h${w - 10}a5 5 0 0 1 5 5v${band - 5}h${-w}z" fill="${P.shade}"/>`
        + `<rect class="ol" x="${x0}" y="${wy}" width="${w}" height="${G.h + 2}" rx="5" fill="none"/>`;
    } else {
      g += R(x0, wy, w, G.h + 2, 6, P.wall);
      g += key === 'sk' || key === 'ch' || key === 'no' ? `<path d="M${x0 + 2} ${wy + 10}h${w - 4}M${x0 + 2} ${wy + 20}h${w - 4}M${x0 + 2} ${wy + 30}h${w - 4}" stroke="${P.shade}" stroke-width="2"/>`
        : `<path d="M${x0 + 2.5} -19h${w - 5}v6h${-(w - 5)}z" fill="${P.shade}"/>`;
    }
    return g;
  },
  L => {
    const {G, P, key, x0, x1, wy} = L;
    let g = R(x0 - 4, wy - 4, x1 - x0 + 8, 7, 3, P.beam);
    if (key !== 'hui') g += R(x0 - 1, wy, 6, G.h, 2, P.beam) + R(x1 - 5, wy, 6, G.h, 2, P.beam);
    if (G.two) g += R(x0 - 3, wy + G.h / 2 - 3, x1 - x0 + 6, 6, 2, P.beam)
      + (key === 'jn' ? `<path d="M${x0 + 8} ${wy + G.h / 2 - 3}v-8M${x0 + 18} ${wy + G.h / 2 - 3}v-8M${x1 - 18} ${wy + G.h / 2 - 3}v-8M${x1 - 8} ${wy + G.h / 2 - 3}v-8M${x0 + 4} ${wy + G.h / 2 - 11}h${x1 - x0 - 8}" stroke="${P.beam}" stroke-width="2.4"/>` : '');
    if (G.tower) g += R(G.tower.x - G.tower.hw - 3, -14 - G.tower.h, 2 * G.tower.hw + 6, 6, 2, P.beam);
    return g;
  },
  L => windowSpots(L).map(([x, y]) => pane(L, x, y)).join('') + (L.G.tower ? pane(L, L.G.tower.x, -11 - L.G.tower.h * .7) : ''),
  L => door(L),
  L => {
    const {G, P, key, x0, x1, wy} = L;
    let g = roofOver(L, x0, x1, wy, G.rh);
    if (G.two && key === 'jn') g += `<path class="ol" d="M${x0 - 8} ${wy + G.h / 2 + 2}L${x0 + 2} ${wy + G.h / 2 - 6}H${x1 - 2}L${x1 + 8} ${wy + G.h / 2 + 2}Z" fill="${P.tile}" style="stroke-width:3"/>`;
    if (G.attic) {
      const dy = wy - G.rh * (key === 'sk' ? .75 : .5), dc = G.cx;
      g += R(dc - 9, dy - 12, 18, 14, 2, P.wall) + pane(L, dc, dy - 5)
        + (key === 'sk' ? `<path class="ol" d="M${dc - 13} ${dy - 10}L${dc} ${dy - 24}L${dc + 13} ${dy - 10}Z" fill="#FFFFFF"/>`
          : `<path class="ol" d="M${dc - 14} ${dy - 10}L${dc - 8} ${dy - 19}H${dc + 8}L${dc + 14} ${dy - 10}Z" fill="${P.tile === '#FFFFFF' ? L.accent : P.tile}"/>`);
    }
    if (G.yard) g += key === 'sk' ? `<path class="ol" d="M${G.yard[0] - 2} -28q0-6 6-6h${G.yard[1] - G.yard[0] - 8}q6 0 6 6z" fill="#FFFFFF" style="stroke-width:2.5"/>`
      : R(G.yard[0] - 2, -34, G.yard[1] - G.yard[0] + 4, 6, 2, P.tile === '#FFFFFF' ? L.accent : P.tile);
    if (G.tower) {
      const {x, hw, h} = G.tower, ty = -14 - h;
      g += key === 'sk' ? `<path class="ol" d="M${x - hw - 5} ${ty + 2}L${x} ${ty - 28}L${x + hw + 5} ${ty + 2}Z" fill="${L.accent}"/><path class="ol" d="M${x - 5} ${ty - 16}L${x} ${ty - 28}L${x + 5} ${ty - 16}q-2.5 3-5 0q-2.5 3-5 0Z" fill="#FFFFFF" style="stroke-width:2"/>`
        : roofOver(L, x - hw, x + hw, ty + 1, 12);
    }
    return g;
  },
  L => {
    const x = L.chimX, top = L.chimTop;
    if (['dome', 'tier', 'step'].includes(L.P.roof)) return '';
    return R(x - 5, top, 10, L.wy - top, 2, L.key === 'hui' ? '#A8A196' : L.key === 'jn' ? '#B9B1A4' : '#C0674E') + R(x - 7, top - 4, 14, 6, 2, L.key === 'sk' ? '#FFFFFF' : '#3E434C');
  },
];
const LAYERS = [0, 1, 2, 3, 4, 6, 5]; // 煙囪畫在屋頂後面

/** 招牌小物（完工才出現），每種都會改變屋子的輪廓 */
function prop(L) {
  const {V, accent, fx0, fx1, roofTop, G, key, sideRight} = L, side = sideRight ? fx1 + 8 : fx0 - 8;
  switch (PROPS[V.prop]) {
    case 'banner': {
      const px = fx0 - 6, top = Math.min(roofTop, -11 - G.h - 10) - 4;
      return `<path d="M${px} -2V${top}" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M${px} -2V${top}" stroke="#9A6A43" stroke-width="2.5"/>`
        + `<path class="ol" d="M${px + 2} ${top + 2}h13v30l-6.5-6-6.5 6z" fill="${accent}" style="stroke-width:2.5"/>`;
    }
    case 'well': {
      const wx = fx0 - 10;
      return `<path d="M${wx - 7} -20V-40M${wx + 7} -20V-40" stroke="${O}" stroke-width="3"/>` + R(wx - 10, -22, 20, 13, 4, '#B5AEA2', 'style="stroke-width:2.5"')
        + `<path class="ol" d="M${wx - 13} -38L${wx} -50L${wx + 13} -38Z" fill="${accent}" style="stroke-width:2.5"/>`;
    }
    case 'tree': {
      const c = key === 'sk' ? '#F7B9CB' : '#6FB35A';
      return R(side - 3, -26, 6, 24, 2, '#8A5636', 'style="stroke-width:2.5"') + blob([[side, -42, 12], [side - 9, -32, 8], [side + 9, -32, 8]], c, 2.5);
    }
    case 'barrels': return R(side - 11, -26, 12, 22, 5, '#A0703F', 'style="stroke-width:2.5"') + R(side + 1, -20, 12, 16, 5, '#B9834F', 'style="stroke-width:2.5"')
      + `<path d="M${side - 11} -20h12M${side - 11} -11h12M${side + 1} -14h12" stroke="${accent}" stroke-width="2"/>`;
    case 'roofSign': {
      const y = roofTop - 6;
      return `<path d="M${G.cx - 9} ${y}v8M${G.cx + 9} ${y}v8" stroke="${O}" stroke-width="3"/>` + R(G.cx - 18, y - 13, 36, 14, 3, accent, 'style="stroke-width:2.5"')
        + `<path d="M${G.cx - 11} ${y - 8}h22M${G.cx - 8} ${y - 4}h16" stroke="#FFFFFF" stroke-width="1.8"/>`;
    }
    default: { // 遮陽棚：比牆還寬，從側面看得出來
      const y = -11 - Math.min(G.h, 40) + 6, a = L.x0 - 8, b = L.x1 + 8;
      return `<path class="ol" d="M${a + 5} ${y}H${b - 5}L${b} ${y + 11}H${a}Z" fill="${accent}" style="stroke-width:2.5"/>`
        + `<path d="M${a + 13} ${y}l-2 11M${a + 25} ${y}l-1 11M${b - 25} ${y}l1 11M${b - 13} ${y}l2 11" stroke="#FFFFFF" stroke-width="3"/>`;
    }
  }
}

function deco(L, full) {
  const {key, x0, x1, wy} = L;
  let g = prop(L);
  if (key === 'jn') g += [x0 + 3, x1 - 3].map(x => `<path d="M${x} ${wy + 2}v5" stroke="${O}" stroke-width="1.6"/><ellipse class="ol" cx="${x}" cy="${wy + 13}" rx="5" ry="6" fill="#E0412F" style="stroke-width:2"/>`).join('');
  if (full && key === 'hui' && PROPS[L.V.prop] !== 'well' && PROPS[L.V.prop] !== 'banner') g += rapeClump(L.fx0 - 4, -2);
  return g;
}

const plot = () => `<ellipse cx="0" cy="-7" rx="40" ry="9" fill="var(--plot)" stroke="#A98C62" stroke-width="3" stroke-dasharray="7 6"/><path d="M-4 -8q-1-9-8-11M-4 -8q1-9 8-12" stroke="#5E9A4A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 -8v-18" stroke="${O}" stroke-width="6" stroke-linecap="round"/><path d="M26 -8v-18" stroke="#B9834F" stroke-width="3" stroke-linecap="round"/>${R(16, -35, 20, 12, 3, '#F3E2C4', 'style="stroke-width:2.5"')}`;
function scaffold(L) {
  const a = L.fx0 - 2, b = L.fx1 + 2, top = Math.min(L.wy, L.G.tower ? -11 - L.G.tower.h : 0) - 6, mid = (top - 4) / 2;
  const d = `M${a} -4V${top}M${b} -4V${top}M${a - 2} ${mid}H${b + 2}M${a - 2} ${top + 6}H${b + 2}`;
  return `<path d="${d}" stroke="${O}" stroke-width="7" stroke-linecap="round" fill="none"/><path d="${d}" stroke="#E0B275" stroke-width="3.6" stroke-linecap="round" fill="none"/>`;
}

/**
 * 一間屋子的圖形（不含 <svg>）。parts：已蓋好的建材數 0～7（0＝空地，1～6 有鷹架）。
 * i：村裡第幾間（決定屋型與特色）。ghost：下一個部位畫成虛影。fresh：剛拿到的部位會掉下來。
 * full：畫完整裝飾（大圖用）。smokeCls：煙會不會飄
 */
function houseBody(key, parts, {i = 0, ghost = false, fresh = false, full = true, smokeCls = 'smoke'} = {}) {
  const L = layout(key, i);
  let body = `<ellipse cx="${(L.fx0 + L.fx1) / 2}" cy="-4" rx="${(L.fx1 - L.fx0) / 2 + 6}" ry="8" fill="#000" opacity=".13"/>`;
  if (parts === 0) body += plot();
  else if (parts < PARTS.length) body += scaffold(L);
  body += LAYERS.map(k => {
    const state = k < parts ? (fresh && k === parts - 1 ? 'part fresh' : 'part') : ghost && k === parts ? 'ghost' : '';
    return state && `<g class="${state}" data-part="${PARTS[k]}">${PIECES[k](L)}</g>`;
  }).join('');
  if (parts === PARTS.length) {
    body += `<g class="${fresh ? 'deco fresh' : 'deco'}">${smoke(L.chimX, L.chimTop - 9, smokeCls)}${deco(L, full)}</g>`;
  }
  return body;
}
const houseAt = (key, parts, x, y, s, i = 0) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${houseBody(key, parts, {full: false, smokeCls: 'smk', i})}</g>`;

const HOUSE_BOX = '-86 -148 172 154';
/** 單獨一間屋子的 SVG（慶祝畫面、總表用）。key：'hui'｜'jn'｜'sk'；i：村裡第幾間 */
export function houseSvg(key, parts, {i = 0, ghost = false, fresh = false} = {}) {
  const shine = fresh && parts === PARTS.length ? sparks(0, -70, 1.3) : '';
  return svg(HOUSE_BOX, houseBody(key, parts, {i, ghost, fresh}) + shine, 'house');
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
  <circle cx="40" cy="42" r="23" fill="#FFD9BC" stroke="${O}" stroke-width="2.5"/>
  <path d="M15 33a25 25 0 0 1 50 0z" fill="#F2A93B" stroke="${O}" stroke-width="2.5"/><rect x="11" y="30" width="58" height="7" rx="3.5" fill="#E58F2A" stroke="${O}" stroke-width="2.5"/>
  <path d="M35 11h10v13H35z" fill="#FFD27A"/>
  <circle cx="31" cy="45" r="3" fill="${O}"/><circle cx="49" cy="45" r="3" fill="${O}"/>
  <circle cx="24" cy="52" r="4" fill="#F59C93" opacity=".75"/><circle cx="56" cy="52" r="4" fill="#F59C93" opacity=".75"/>
  <path d="M35 52q5 5 10 0" fill="none" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>
  <g class="arm"><path d="M54 68 66 58" stroke="${O}" stroke-width="11" stroke-linecap="round"/><path d="M54 68 66 58" stroke="#F6C453" stroke-width="7" stroke-linecap="round"/>
    <path d="M67 60V42" stroke="#8A5636" stroke-width="4" stroke-linecap="round"/><rect x="58" y="35" width="19" height="10" rx="3" fill="#9AA0A8" stroke="${O}" stroke-width="2"/>
    <circle cx="66" cy="58" r="5.5" fill="#FFD9BC" stroke="${O}" stroke-width="2"/></g>`;
export const workerSvg = () => svg('0 0 80 100', WORKER, 'worker');

/** 紅色的寶寶章（寶寶臉印） */
export const stampSvg = () => svg('0 0 64 64', `
  <g fill="none" stroke="#C4453A" stroke-linecap="round">
    <circle cx="32" cy="32" r="29" stroke-width="4"/><circle cx="32" cy="32" r="23" stroke-width="1.5" stroke-dasharray="3 4"/>
    <path d="M26 39q6 6 12 0M30 17q6-5 6 1" stroke-width="3"/>
  </g><circle cx="24" cy="30" r="3.2" fill="#C4453A"/><circle cx="40" cy="30" r="3.2" fill="#C4453A"/>`, 'stamp');

/** 工地卡的大圖：寶寶工人＋施工中的屋子（下一個部位是虛影）。i：村裡第幾間 */
export function siteSvg(key, parts, i = 0) {
  const L = layout(key, i), top = Math.floor(Math.min(L.roofTop - 26, L.chimTop - 30, L.G.tower ? -45 - L.G.tower.h : 0, -86));
  return svg(`-150 ${top} 270 ${6 - top}`, houseBody(key, parts, {ghost: true, i}) + place(workerSvg(), -150, -72, 56, 70, 'site-worker'), 'site-art');
}

// ---------- 各村的風景（每村 8 樣，造型和名字都不同） ----------

// 每樣都畫在以 (x, y) 為地面中心、約 60×50 的範圍內；地圖和「拿到風景」的小圖共用
const at = (x, y, body) => `<g transform="translate(${x} ${y})">${body}</g>`;
const ln = (d, color = O, w = 2.5) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${O}" stroke-width="1.8"/>`;
const shape = (d, fill, sw = 2.5) => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${O}" stroke-width="2.5"/>`;
const lily = (x, y) => oval(x, y, 8, 4, '#6FA85C');
const water = d => shape(d, 'var(--water)') + ln('M-14 -2q5-4 10 0t10 0', '#FFFFFF', 2);

// 徽派山村：竹、水車、牌坊、油菜花
const bamboo = (x, y) => at(x, y, [[-7, 30], [1, 38], [9, 26]].map(([bx, h]) =>
  ln(`M${bx} 0v${-h}`, O, 6) + ln(`M${bx} 0v${-h}`, '#7FB65A', 3.5) + ln(`M${bx - 3} ${-h * .55}h6`, O, 1.5)
  + shape(`M${bx} ${-h}q10-8 14-1q-8 6-14 1zM${bx} ${-h + 6}q-10-8-14-1q8 6 14 1z`, '#6FA85C', 1.8)).join(''));
const slabBridge = (x, y) => at(x, y, shape('M-26 0v-9h52v9h-7v-4h-38v4z', '#C9C2B4') + ln('M-18-9v-8M0-9v-8M18-9v-8M-20-17h40'));
const moonPond = (x, y) => at(x, y, water('M-34-12q34-18 68 0q-8 22-34 22t-34-22z') + lily(-14, -2) + lily(15, 0) + dot(2, -7, 4, '#FDE3EA'));
const rape = (x, y) => at(x, y, ln('M-17 0h34', '#5E9A4A', 4) + [-14, -5, 4, 13].map((dx, i) => ln(`M${dx} 0v${i % 2 ? -13 : -9}`, '#5E9A4A', 2.5) + dot(dx, i % 2 ? -15 : -11, 5, '#F7D23E')).join(''));
const waterWheel = (x, y) => at(x, y, oval(0, -22, 20, 20, '#C99A62') + oval(0, -22, 12, 12, 'var(--water)')
  + ln('M0-44v44M-22-22h44M-15-37l30 30M15-37l-30 30') + dot(0, -22, 4, '#8A5636') + shape('M-24 0q12-8 24 0t24 0v6h-48z', 'var(--water)'));
const paifang = (x, y) => at(x, y, shape('M-20 0v-34h7v34zM13 0v-34h7v34z', '#D8D2C6') + shape('M-24-28h48v-8h-48z', '#D8D2C6')
  + shape('M-30-36q10-2 14-10h32q4 8 14 10z', '#5A5F66') + shape('M-9-26h18v8h-18z', '#E2604E', 1.8));
const redLanterns = (x, y) => at(x, y, lanterns(-45, -34, 0, -12, 45, -34, 5));

// 江南水鄉：垂柳、石拱橋、荷花、烏篷船、涼亭、桃花、花燈
const willow = (x, y) => at(x, y, ln('M0 0q-3-16 0-28', O, 7) + ln('M0 0q-3-16 0-28', '#8A5636', 4)
  + blob([[0, -34, 11], [-9, -29, 8], [9, -29, 8]], '#A9CF6A', 2.5) + ln('M-12-27q-5 10-3 20M-5-26q-2 8-1 15M6-26q3 8 1 17M13-28q5 9 3 18', '#7FAE45', 2.5));
const stoneArch = (x, y) => archBridge(x, y + 4, 46);
const lotus = (x, y) => at(x, y, oval(0, -8, 34, 14, 'var(--water)') + lily(-18, -5) + lily(19, -10) + blob([[1, -13, 5], [-6, -9, 4], [8, -9, 4]], '#F7B9CB', 1.8));
const boat = (x, y) => at(x, y, ln('M-30 3q8-4 16 0t16 0t16 0t12 0', 'var(--water)', 6) + shape('M-28-10q28 12 56 0q-5 14-14 14h-28q-9 0-14-14z', '#8A5636')
  + shape('M-13-7q0-17 13-17t13 17z', '#4B4F57') + ln('M16-8l12-24'));
const pavilion = (x, y) => at(x, y, shape('M-22 0v-6h44v6z', '#DDD6C8') + ln('M-15-6v-20M15-6v-20M0-6v-20', '#B4452F', 4)
  + shape('M-28-24q12-2 18-14l10-8l10 8q6 12 18 14q-28 6-56 0z', '#4E6E78') + dot(0, -48, 3, '#F6C453'));
const peach = (x, y) => at(x, y, ln('M0 0v-18l-8-8M0-14l8-9', O, 6) + ln('M0 0v-18l-8-8M0-14l8-9', '#8A5636', 3)
  + blob([[-10, -29, 9], [9, -28, 10], [0, -37, 9]], '#F58FA8', 2.5) + [[-11, -30], [8, -26], [2, -38]].map(([px, py]) => dot(px, py, 2.5, '#FDE3EA')).join(''));
const floatLamps = (x, y) => at(x, y, [[-12, -14], [10, 0], [-6, 14]].map(([px, py]) =>
  shape(`M${px - 9} ${py}q9 8 18 0l-4-3h-10z`, '#F7B9CB', 1.8) + dot(px, py - 5, 4, '#F6C453')).join(''));

// 雪山櫻花村：櫻花、紅橋、溫泉、雪人、鳥居、石燈籠、串燈
const cherry = (x, y) => sakura(x, y, .95);
const redBridge = (x, y) => at(x, y, shape('M-28 2q28-24 56 0v7q-28-22-56 0z', '#D5503F') + ln('M-26 2v-10M-9-9v-10M9-9v-10M26 2v-10', '#D5503F', 3.5) + ln('M-28-8q28-24 56 0', '#D5503F', 3.5));
const hotSpring = (x, y) => at(x, y, oval(0, -8, 30, 13, '#BFE9E2') + [[-30, -5], [-24, 4], [-8, 8], [10, 8], [26, 3], [30, -9], [-28, -16], [26, -17]]
  .map(([px, py]) => oval(px, py, 7, 5, '#B5AEA2')).join('') + ln('M-10-20q-6-7 0-13t0-12M8-18q-6-7 0-13t0-12', '#FFFFFF', 3));
const snowman = (x, y) => at(x, y, dot(0, -11, 12, '#FFFFFF') + dot(0, -29, 8.5, '#FFFFFF') + shape('M-8-35h16l-3-11h-10z', '#4F8FD6')
  + shape('M-8-23q8 5 16 0v5q-8 5-16 0z', '#E2604E', 1.8) + dot(-3, -31, 1.4, O) + dot(3, -31, 1.4, O) + shape('M0-28l8 2l-8 1z', '#F2A93B', 1.5));
const torii = (x, y) => at(x, y, shape('M-19 0v-34h6v34zM13 0v-34h6v34z', '#D5503F') + shape('M-24-30h48v5h-48z', '#D5503F') + shape('M-29-43q29 8 58 0v8q-29 7-58 0z', '#D5503F'));
const stoneLamp = (x, y) => at(x, y, shape('M-10 0v-5h20v5z', '#B5AEA2') + shape('M-4-5v-12h8v12z', '#B5AEA2') + shape('M-9-17v-12h18v12z', '#CFC8BA')
  + shape('M-4-20v-6h8v6z', '#F6C453', 1.8) + shape('M-15-29l15-11l15 11z', '#8F887C') + dot(0, -42, 3, '#FFFFFF'));
const stringLights = (x, y) => at(x, y, ln('M-48-30q48 26 96 0') + [[-34, -22], [-18, -18], [0, -16], [18, -18], [34, -22]]
  .map(([px, py], i) => dot(px, py, 4.5, ['#E2604E', '#F7D23E', '#4FAE84', '#4F8FD6', '#9C6ADE'][i])).join(''));


// ---------- 其他國家的風景 ----------

const trunk = (h, c = '#8A5636') => ln(`M0 0v${-h}`, O, 7) + ln(`M0 0v${-h}`, c, 4);
const crown = (cs, fill) => blob(cs, fill, 2.5);
const strings = colors => (x, y) => at(x, y, ln('M-48-30q48 26 96 0') + [[-34, -22], [-18, -18], [0, -16], [18, -18], [34, -22]]
  .map(([px, py], i) => shape(`M${px - 5} ${py - 3}h10l-5 11z`, colors[i % colors.length], 1.8)).join(''));
const pool = fill => (x, y) => at(x, y, oval(0, -9, 32, 13, fill) + ln('M-16-10q6-4 12 0t12 0', '#FFFFFF', 2));
const patch = (leaf, head) => (x, y) => at(x, y, [-13, -4, 5, 14].map((dx, i) => ln(`M${dx} 0v${i % 2 ? -14 : -10}`, leaf, 3) + dot(dx, i % 2 ? -17 : -13, 5, head[i % head.length])).join(''));
const flatBridge = (deck, rail) => (x, y) => at(x, y, shape('M-28 0v-8q28-14 56 0v8q-28-12-56 0z', deck) + ln('M-22-8v-10M0-13v-10M22-8v-10M-24-18q24-12 48 0', rail, 3));
// 希臘
const olive = (x, y) => at(x, y, trunk(18) + crown([[0, -28, 11], [-10, -22, 8], [10, -23, 8]], '#9DB48A') + [[-6, -26], [7, -30], [3, -20]].map(([px, py]) => dot(px, py, 2.2, '#4B5A3A')).join(''));
const windmillWhite = (x, y) => at(x, y, shape('M-12 0l3-30h18l3 30z', '#FFFFFF') + shape('M-12-30q12-18 24 0z', '#2E6FC4') + ln('M-20-52l40 36M20-52l-40 36') + dot(0, -34, 3, '#8A5636'));
const bell = (x, y) => at(x, y, shape('M-18 0v-30q18-18 36 0v30h-9v-22q-9-10-18 0v22z', '#FFFFFF') + shape('M-6-26q6-12 12 0z', '#F6C453', 1.8) + ln('M0-44v-8M-4-49h8'));
const sailboat = (x, y) => at(x, y, shape('M-24-8h48q-6 10-14 10h-20q-8 0-14-10z', '#2E6FC4') + ln('M0-8v-36') + shape('M2-42q22 14 20 30h-20z', '#FFFFFF') + shape('M-2-38q-16 14-16 26h16z', '#E2604E'));
const bougain = (x, y) => at(x, y, shape('M-9 0l-3-12h24l-3 12z', '#C4693F') + crown([[0, -22, 10], [-9, -16, 7], [9, -17, 7]], '#E0457B'));
// 摩洛哥
const palm = (x, y) => at(x, y, ln('M0 0q6-18 0-34', O, 8) + ln('M0 0q6-18 0-34', '#B9834F', 5) + [-1, 1].map(d => shape(`M0-34q${d * 16}-12 ${d * 24} 6q${-d * 12}-8 ${-d * 24}-6zM0-34q${d * 8}-18 ${d * 22}-12q${-d * 14} 0 ${-d * 22} 12z`, '#4F9A56', 2)).join('') + dot(-4, -30, 3, '#C4693F') + dot(4, -30, 3, '#C4693F'));
const archGate = (x, y) => at(x, y, shape('M-22 0v-40h44v40h-10v-20q0-14-12-18q-12 4-12 18v20z', '#D98A5B') + ln('M-22-40h44', '#1F7A78', 5) + ln('M-18-46h6M-3-46h6M12-46h6', '#1F7A78', 5));
const camel = (x, y) => at(x, y, ln('M-14 0v-14M-6 0v-14M8 0v-14M16 0v-14', '#B9834F', 4) + shape('M-20-14q0-12 10-12q6-14 14 0q14 0 16 10v2z', '#D9A86A') + ln('M17-18q8-2 8-16', '#D9A86A', 7) + oval(28, -36, 7, 5, '#D9A86A') + dot(29, -37, 1.3, O));
const tent = (x, y) => at(x, y, shape('M-28 0l28-34l28 34z', '#C2473A') + shape('M-8 0l8-20l8 20z', '#4A2A22') + ln('M-18-12h36', '#F6C453', 4) + ln('M0-34v-10') + shape('M0-44l12 4l-12 4z', '#1F7A78', 1.8));
const jars = (x, y) => at(x, y, [[-12, 10], [3, 14], [16, 8]].map(([dx, r], i) => shape(`M${dx - 4} ${-r * 2}h8v3q8 4 4 ${r}q-2 6-8 6t-8-6q-4-${r - 4} 4-${r}z`, ['#1F7A78', '#C4693F', '#D9A33A'][i], 2)).join(''));
// 荷蘭
const poplar = (x, y) => at(x, y, trunk(10) + shape('M0-46q14 16 8 34h-16q-6-18 8-34z', '#5E9A4A'));
const dutchMill = (x, y) => at(x, y, shape('M-15 0l5-32h20l5 32z', '#F2E3C6') + shape('M-11-32q11-14 22 0z', '#7A2E3A') + shape('M0-36l-20-18l7-7zM0-36l18-20l7 7zM0-36l20 18l-7 7zM0-36l-18 20l-7-7z', '#FFFFFF', 2) + dot(0, -36, 3.5, '#8A5636') + shape('M-5 0v-9a5 5 0 0 1 10 0v9z', '#2F5D46', 1.8));
const bike = (x, y) => at(x, y, [-14, 14].map(cx => `<circle cx="${cx}" cy="-10" r="10" fill="none" stroke="${O}" stroke-width="3"/>`).join('') + ln('M-14-10l10-14h14l4 14h-18l10-18M8-24l2-6h6', '#E2862F', 3) + shape('M-8-28h10v4h-10z', '#7A2E3A', 1.5));
const cow = (x, y) => at(x, y, ln('M-12 0v-9M12 0v-9', O, 5) + shape('M-20-26h32q6 0 6 8v4q0 6-6 6h-28q-6 0-6-8z', '#FFFFFF') + shape('M-12-24q10-3 12 6q-8 6-12-6z', '#3E3A3A', 1) + oval(20, -26, 9, 8, '#FFFFFF') + oval(22, -23, 6, 4, '#F7B9CB') + dot(18, -29, 1.4, O) + dot(24, -29, 1.4, O));
// 挪威
const pine = (x, y) => at(x, y, trunk(8) + shape('M-13-8l13-16l13 16zM-11-18l11-15l11 15zM-8-29l8-14l8 14z', '#2F6B4F') + ln('M-4-37l4-6l4 6', '#FFFFFF', 3));
const dock = (x, y) => at(x, y, shape('M-28-8h56v6h-56z', '#9A6A43') + ln('M-22-2v8M0-2v8M22-2v8M-22-8v-8M22-8v-8', O, 4));
const ice = (x, y) => at(x, y, oval(0, -5, 32, 9, 'var(--water)') + shape('M-20-6l10-22l8 10l7-16l13 28z', '#FFFFFF') + ln('M-10-28l3 18M5-34l2 22', '#BFD9EA', 2));
const longship = (x, y) => at(x, y, shape('M-30-14q4 16 18 16h26q12 0 16-18l-10 8h-42z', '#8A5636') + ln('M0-8v-36') + shape('M-16-42h32v26h-32z', '#F4EBDD') + ln('M-7-42v26M7-42v26', '#C0392F', 5) + ln('M30-16q6-8-2-14', O, 3));
const reindeer = (x, y) => at(x, y, ln('M-10 0v-12M-3 0v-12M8 0v-12M14 0v-12', O, 3.5) + oval(2, -18, 17, 9, '#A9784F') + oval(19, -31, 7, 7, '#A9784F') + ln('M17-37q-4-10-10-9M15-42l-2-6M23-37q4-10 10-9M25-42l2-6', '#7A5130', 2.5) + dot(23, -29, 2.5, '#E2503E'));
const woodStack = (x, y) => at(x, y, [[-12, -6], [0, -6], [12, -6], [-6, -16], [6, -16], [0, -26]].map(([px, py]) => dot(px, py, 6, '#C99A62') + dot(px, py, 2, '#8A5636')).join(''));
// 泰國
const banana = (x, y) => at(x, y, trunk(20, '#7FAE45') + [[-18, -34], [18, -36], [-8, -46], [10, -48]].map(([px, py]) => shape(`M0-18Q${px - 6} ${py} ${px} ${py}Q${px + 6} ${py + 12} 0-18z`, '#5FAF52', 2)).join(''));
const stupa = (x, y) => at(x, y, shape('M-18 0v-7h36v7z', '#E8D2A0') + shape('M-13-7q0-22 13-24q13 2 13 24z', '#F6C453') + shape('M-5-31l5-24l5 24z', '#F6C453') + dot(0, -55, 2.5, '#FFFFFF'));
const elephant = (x, y) => at(x, y, ln('M-13 0v-12M-3 0v-12M9 0v-12', '#9AA4B0', 8) + oval(-3, -22, 19, 14, '#9AA4B0') + oval(15, -27, 11, 11, '#9AA4B0') + ln('M23-22q6 8 2 18q-2 5 4 4', '#9AA4B0', 6) + oval(11, -27, 6, 8, '#B9C2CC') + dot(20, -30, 1.5, O) + shape('M-14-34h20l-3 12h-14z', '#D9482F', 1.8));
const longtail = (x, y) => at(x, y, shape('M-30-12q10 14 30 14t32-22q-14 12-32 12t-30-4z', '#8A5636') + ln('M26-16l6-12', '#E2503E', 4) + ln('M-8-10v-14M8-10v-14', O, 2.5) + shape('M-14-22q14-12 28 0z', '#D9482F') + dot(-2, -12, 4, '#F6C453') + dot(7, -12, 4, '#5FAF52'));
const lotusGold = (x, y) => at(x, y, oval(0, -4, 16, 5, '#6FA85C') + shape('M0-6q-16-4-14-18q10 4 14 18q4-14 14-18q2 14-14 18z', '#F58FA8', 2) + shape('M0-6q-9-12 0-24q9 12 0 24z', '#FDE3EA', 2));
// 法國
const cypress = (x, y) => at(x, y, trunk(6) + shape('M0-52q12 22 7 46h-14q-5-24 7-46z', '#3F6B4A'));
const lavender = (x, y) => at(x, y, [-16, -8, 0, 8, 16].map(dx => ln(`M${dx} 0v-9`, '#5E8C4A', 2.5) + ln(`M${dx} -10v-12`, '#8B6BC4', 5)).join(''));
const fountain = (x, y) => at(x, y, oval(0, -6, 28, 10, 'var(--water)') + shape('M-4-6v-18h8v18z', '#DDD6C8') + oval(0, -25, 13, 5, '#DDD6C8') + ln('M0-30q-14-14-18 8M0-30q14-14 18 8', '#7FC4DC', 2.5));
const balloon = (x, y) => at(x, y, shape('M0-52c-20 0-22 26-4 38h8c18-12 16-38-4-38z', '#E8A0B8') + ln('M0-52q-9 18-2 38M0-52q9 18 2 38', '#7B5EA7', 3) + ln('M-4-14l1 8M4-14l-1 8', O, 1.5) + shape('M-5-6h10v7h-10z', '#9A6A43', 1.8));
const grapes = (x, y) => at(x, y, ln('M-20 0v-24M20 0v-24M-22-22h44', '#9A6A43', 3) + [-9, 9].map(dx => [[-4, -16], [4, -16], [0, -10]].map(([px, py]) => dot(px + dx, py, 4, '#7B5EA7')).join('') + shape(`M${dx - 6}-21q6-7 12 0q-6 5-12 0z`, '#5FAF52', 1.5)).join(''));
// 墨西哥
const cactus = (x, y) => at(x, y, ln('M0 0v-38M0-18h-11v-14M0-24h11v-12', O, 11) + ln('M0 0v-38M0-18h-11v-14M0-24h11v-12', '#4FA564', 7) + dot(0, -40, 3.5, '#E0457B'));
const pinata = (x, y) => at(x, y, ln('M-20 0v-46h26v8', '#8A5636', 4) + shape('M6-38l5 8l10-1l-6 8l6 8l-10-1l-5 8l-5-8l-10 1l6-8l-6-8l10 1z', '#E0457B') + dot(6, -22, 5, '#1F9E9A'));
const kiosk = (x, y) => at(x, y, shape('M-24 0v-9h48v9z', '#1F9E9A') + ln('M-17-9v-20M0-9v-20M17-9v-20', '#E0457B', 4) + shape('M-29-29q29-28 58 0z', '#F4D35E') + dot(0, -46, 3.5, '#E2503E'));
const guitar = (x, y) => at(x, y, oval(0, -12, 13, 12, '#D9902F') + oval(0, -28, 9, 8, '#D9902F') + dot(0, -14, 4, '#4A2A22') + ln('M0-34v-18', '#8A5636', 5) + shape('M-4-58h8v7h-8z', '#4A2A22', 1.5));
// 韓國
const maple = (x, y) => at(x, y, trunk(18) + crown([[0, -31, 12], [-12, -24, 9], [12, -24, 9], [0, -40, 8]], '#E2603A') + [[-7, -30], [6, -36], [10, -23]].map(([px, py]) => dot(px, py, 2.5, '#F6C453')).join(''));
const onggi = (x, y) => at(x, y, [[-17, 0, 1], [3, 0, 1.25], [20, 0, .85]].map(([dx, dy, k]) => `<g transform="translate(${dx} ${dy}) scale(${k})">${shape('M-7-18h14q8 6 3 14q-3 4-10 4t-10-4q-5-8 3-14z', '#7A4A2C', 2)}${shape('M-9-23h18v5h-18z', '#4A2A22', 2)}</g>`).join(''));
const jeongja = (x, y) => at(x, y, shape('M-22-8h44v6h-44z', '#9A6A43') + ln('M-17-2v4M17-2v4M-15-8v-18M15-8v-18', '#B8362B', 4) + shape('M-32-30q14 4 18-14h28q4 18 18 14q-8 8-14 6h-36q-6 2-14-6z', '#3F4650'));
const jangseung = (x, y) => at(x, y, [-10, 10].map((dx, i) => shape(`M${dx - 6} 0v-34q6-8 12 0v34z`, '#B9834F') + dot(dx - 2.5, -27, 1.8, O) + dot(dx + 2.5, -27, 1.8, O) + ln(`M${dx - 3}-18h6`, i ? '#B8362B' : O, 3)).join(''));
const persimmon = (x, y) => at(x, y, ln('M-22-34h44', '#8A5636', 3) + [-15, -5, 5, 15].map(dx => ln(`M${dx}-34v18`, O, 1.5) + dot(dx, -26, 4, '#F2822B') + dot(dx, -16, 4, '#F2822B')).join(''));
// 瑞士
const fir = pine;
const haystack = (x, y) => at(x, y, shape('M-20 0q0-34 20-34t20 34z', '#E8C463') + ln('M-10-8l4-14M2-6l2-18M12-8l-2-12', '#B98F32', 2) + ln('M0-34v-8'));
const chapel = (x, y) => at(x, y, shape('M-18 0v-22l12-10l12 10v22z', '#FFFFFF') + shape('M6 0v-36h14v36z', '#FFFFFF') + shape('M4-36l9-18l9 18z', '#D0342C') + shape('M-21-21l15-14l15 14z', '#5B3A28') + dot(13, -26, 3.5, '#FFE3A0'));
const cableCar = (x, y) => at(x, y, ln('M-30-52L30-40', O, 2.5) + ln('M0-46v12') + shape('M-16-34h32q4 14-2 24h-28q-6-10-2-24z', '#D0342C') + shape('M-11-29h9v10h-9zM2-29h9v10h-9z', '#CFE3EC', 1.5));
const goat = (x, y) => at(x, y, ln('M-10 0v-11M-3 0v-11M7 0v-11M13 0v-11', O, 3.5) + oval(1, -17, 15, 9, '#FFFFFF') + oval(17, -28, 7, 7, '#FFFFFF') + ln('M14-34q-2-8-8-8M20-34q2-8 8-8', '#9A8A72', 3) + dot(19, -29, 1.4, O) + dot(10, -17, 4, '#F6C453'));

// 水道：寬度、彎度、顏色各村不同
const STREAM = {
  hui: {w: 17, sway: 24, step: 80, fill: '#7FC4B4'},
  jn: {w: 31, sway: 9, step: 150, fill: 'var(--water)'},
  sk: {w: 21, sway: 18, step: 105, fill: '#BFE9E2'},
  gr: {w: 28, sway: 30, step: 150, fill: '#3F8FD2'},
  ma: {w: 14, sway: 34, step: 100, fill: '#4FB8B0'},
  nl: {w: 26, sway: 0, step: 200, fill: 'var(--water)'},
  no: {w: 34, sway: 28, step: 90, fill: '#3E6E94'},
  th: {w: 32, sway: 20, step: 120, fill: '#8FBF9F'},
  fr: {w: 15, sway: 26, step: 130, fill: '#9CC3E0'},
  mx: {w: 18, sway: 12, step: 60, fill: '#35BFC4'},
  kr: {w: 20, sway: 22, step: 140, fill: '#7FB4C8'},
  ch: {w: 19, sway: 32, step: 75, fill: '#A8DCF0'},
};
const miniStream = (key, name) => ({name, draw: (x, y) => at(x, y, ln('M-26 4q13-30 26-16t26-18', O, STREAM[key].w * .6 + 6) + ln('M-26 4q13-30 26-16t26-18', STREAM[key].fill, STREAM[key].w * .6))});
const item = (name, draw) => ({name, draw});

/** 順序固定：水道、沿邊的樹、跨水的橋、兩排屋子間／花園的景物。第 n 間解鎖哪一樣見 city.js 的 sceneCount */
export const DECORS = {
  hui: [miniStream('hui', '山澗小溪'), item('翠竹林', bamboo), item('青石板橋', slabBridge), item('月沼蓮池', moonPond),
    item('油菜花田', rape), item('老水車', waterWheel), item('石牌坊', paifang), item('紅燈籠', redLanterns)],
  jn: [miniStream('jn', '水鄉運河'), item('垂楊柳', willow), item('石拱橋', stoneArch), item('荷花池', lotus),
    item('烏篷船', boat), item('臨水涼亭', pavilion), item('桃花樹', peach), item('水上花燈', floatLamps)],
  sk: [miniStream('sk', '溫泉溪'), item('櫻花樹', cherry), item('朱紅木橋', redBridge), item('露天溫泉', hotSpring),
    item('小雪人', snowman), item('紅鳥居', torii), item('石燈籠', stoneLamp), item('彩色串燈', stringLights)],
  gr: [miniStream('gr', '愛琴海灣'), item('橄欖樹', olive), item('藍白小橋', flatBridge('#FFFFFF', '#2E6FC4')), item('藍色泳池', pool('#5FB8E8')),
    item('九重葛', bougain), item('白風車', windmillWhite), item('鐘樓拱門', bell), item('愛琴帆船', sailboat)],
  ma: [miniStream('ma', '綠洲水渠'), item('椰棗樹', palm), item('泥磚小橋', flatBridge('#C98258', '#7A3E2A')), item('綠洲水池', pool('#4FB8B0')),
    item('彩陶甕', jars), item('馬蹄拱門', archGate), item('沙漠駱駝', camel), item('商旅帳篷', tent)],
  nl: [miniStream('nl', '直線運河'), item('白楊樹', poplar), item('吊橋', flatBridge('#F4EBDD', '#2F5D46')), item('鴨子池', pool('#8EC9DA')),
    item('鬱金香田', patch('#4F8F4A', ['#E2503E', '#F7D23E', '#E0457B', '#F2862F'])), item('大風車', dutchMill), item('腳踏車', bike), item('乳牛', cow)],
  no: [miniStream('no', '深藍峽灣'), item('雪松林', pine), item('木棧橋', dock), item('浮冰', ice),
    item('柴堆', woodStack), item('維京長船', longship), item('紅鼻馴鹿', reindeer), item('漁村旗串', strings(['#C0392F', '#1F4E79', '#FFFFFF']))],
  th: [miniStream('th', '昭披耶河'), item('芭蕉樹', banana), item('金漆木橋', flatBridge('#D9482F', '#C9962A')), item('蓮花座', lotusGold),
    item('雞蛋花', patch('#4F8F4A', ['#FFF6C9', '#FFFFFF'])), item('金色佛塔', stupa), item('小象', elephant), item('長尾船', longtail)],
  fr: [miniStream('fr', '普羅旺斯溪'), item('絲柏樹', cypress), item('石拱橋', stoneArch), item('噴水池', fountain),
    item('薰衣草田', lavender), item('葡萄架', grapes), item('熱氣球', balloon), item('節慶旗串', strings(['#7B5EA7', '#F4EBDD', '#C4693F']))],
  mx: [miniStream('mx', '松石水道'), item('仙人掌', cactus), item('彩繪橋', flatBridge('#F4D35E', '#E0457B')), item('磁磚水池', pool('#35BFC4')),
    item('萬壽菊', patch('#4F8F4A', ['#F2A02F', '#F7C23E'])), item('廣場涼亭', kiosk), item('派對紙偶', pinata), item('彩色剪紙旗', strings(['#E0457B', '#1F9E9A', '#F4D35E', '#7B3FA0']))],
  kr: [miniStream('kr', '清溪川'), item('紅楓樹', maple), item('石墩橋', slabBridge), item('蓮塘', lotus),
    item('醬缸台', onggi), item('八角亭', jeongja), item('守村木偶', jangseung), item('柿餅架', persimmon)],
  ch: [miniStream('ch', '融雪急流'), item('高山冷杉', fir), item('廊木橋', flatBridge('#9A6537', '#5B3A28')), item('高山湖', pool('#A8DCF0')),
    item('小白花', patch('#4F8F4A', ['#FFFFFF', '#F7E27A'])), item('山間教堂', chapel), item('紅色纜車', cableCar), item('山羊', goat)],
};
// 手上吊掛類（跨在屋子之間）的第 8 樣；其他村的第 8 樣放花園
const HANGING = ['hui', 'sk', 'no', 'fr', 'mx'];
const SECOND_YARD = {gr: 'sail', ma: 'camp'};
export const decorSvg = (key, index) => svg('0 0 120 116', `<g transform="translate(60 92) scale(1.2)">${DECORS[key][index].draw(0, 0)}</g>`, 'decor');

// ---------- 浮島地圖（寬 390） ----------

/** 小島上的迷你屋：每間只有 4～6 個圖形，屋型（寬窄、高低、塔樓、院子）跟大圖一樣。mist＝霧裡的剪影（只用淡色，不模糊） */
function miniHouse(key, x, y, s, i, mist) {
  const {G, P, accent, x0, x1, wy} = layout(key, i);
  const line = mist ? 'var(--mist-line)' : O, st = `stroke="${line}" stroke-width="${mist ? 5 : 8}" stroke-linejoin="round"`;
  const wall = mist ? 'var(--mist-house)' : P.wall;
  const roof = mist ? 'var(--mist-roof)' : key === 'sk' || P.roof === 'dome' ? accent : P.tile;
  const box = (a, b, top) => `<path d="M${a} -2V${top}H${b}V-2Z" fill="${wall}" ${st}/>`;
  const cap = (a, b, top, rh) => P.roof === 'dome' ? `<path d="M${a} ${top}A${(b - a) / 2} ${(b - a) / 2} 0 0 1 ${b} ${top}Z" fill="${roof}" ${st}/>`
    : P.roof === 'flat' ? `<path d="M${a - 6} ${top + 2}V${top - 10}H${b + 6}V${top + 2}Z" fill="${roof}" ${st}/>`
    : key === 'sk' || TALL.includes(P.roof) || P.roof === 'chalet'
    ? `<path d="M${a - 10} ${top + 3}L${(a + b) / 2} ${top - rh - 12}L${b + 10} ${top + 3}Z" fill="${roof}" ${st}/>`
    : `<path d="M${a - 9} ${top + 2}${key === 'jn' ? `Q${a - 4} ${top - 2} ${a + 4}` : `L${a + 4}`} ${top - rh}H${b - 4}${key === 'jn' ? `Q${b + 4} ${top - 2}` : 'L'} ${b + 9} ${top + 2}Z" fill="${roof}" ${st}/>`;
  let b = '';
  if (G.yard) b += box(G.yard[0], G.yard[1], -28);
  if (G.tower) b += box(G.tower.x - G.tower.hw, G.tower.x + G.tower.hw, -11 - G.tower.h) + cap(G.tower.x - G.tower.hw, G.tower.x + G.tower.hw, -11 - G.tower.h, 10);
  b += box(x0, x1, wy) + cap(x0, x1, wy, G.rh + (G.attic ? 8 : 0));
  b += `<path d="M${G.cx - 8} -2V-24H${G.cx + 8}V-2Z" fill="${mist ? 'var(--mist-roof)' : key === 'sk' ? accent : P.door}"/>`;
  if (!mist && key === 'jn') b += `<circle cx="${x0 + 6}" cy="${wy + 14}" r="6" fill="#E0412F"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
}

/** 雪山：三角形＋山頂積雪，不用 clipPath，深淺色都靠變數 */
const mountains = peaks => peaks.map(([x, y, w, base]) => {
  const sy = y + (base - y) * .38, sw = w * .38, step = sw * 2 / 3;
  return `<path d="M${x - w} ${base}L${x} ${y}L${x + w} ${base}Z" fill="var(--mountain)" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M${x - sw} ${sy}L${x} ${y}L${x + sw} ${sy}q${-step / 2} 7 ${-step} 0q${-step / 2} 7 ${-step} 0q${-step / 2} 7 ${-step} 0Z" fill="var(--snow)" stroke="${O}" stroke-width="2.5" stroke-linejoin="round"/>`;
}).join('');

/** 島後面的遠景，只放右半邊，不壓到左邊的村名旗子 */
function backdrop(key, T) {
  const hill = (d, fill) => `<path d="${d}" fill="${fill}" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`;
  const sun = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${O}" stroke-width="2.5"/>`;
  const peaks = () => mountains([[236, T - 52, 52, T + 40], [296, T - 70, 62, T + 40], [345, T - 40, 40, T + 40]]);
  if (key === 'sk' || key === 'ch') return peaks();
  if (key === 'no') return `<path d="M200 ${T - 40}q45-40 90-8t80-22M214 ${T - 18}q50-34 90-6t66-18" fill="none" stroke="#6FE0B0" stroke-width="9" stroke-linecap="round" opacity=".75"/>` + peaks();
  if (key === 'ma') return sun(318, T - 52, 20, '#F7D23E') + hill(`M190 ${T + 30}Q245 ${T - 44} 300 ${T + 10}Q335 ${T - 26} 370 ${T + 30}Z`, '#E8B26A');
  if (key === 'gr') return sun(325, T - 54, 18, '#FFE08A') + hill(`M205 ${T + 30}q40-70 80-40t80 40z`, '#E9E2D3') + hill(`M262 ${T - 22}q14-20 28 0z`, '#2E6FC4');
  if (key === 'th') return [[245, 40], [300, 70], [345, 46]].map(([x, h]) => hill(`M${x - 24} ${T + 20}L${x} ${T - h}L${x + 24} ${T + 20}Z`, '#F6C453')).join('');
  if (key === 'mx') return [['#E0617F', 215, 38], ['#4FB8B0', 262, 56], ['#F4D35E', 312, 34]].map(([c, x, h]) => hill(`M${x} ${T + 20}v${-h - 20}h44v${h + 20}z`, c)).join('');
  if (key === 'kr') return hill(`M195 ${T + 30}Q250 ${T - 70} 305 ${T + 10}Q335 ${T - 38} 372 ${T + 30}Z`, '#D9763F');
  if (key === 'fr') return hill(`M195 ${T + 30}Q250 ${T - 46} 310 ${T}Q340 ${T - 26} 372 ${T + 30}Z`, '#A98BD0');
  if (key === 'nl') return [[262, 56], [330, 40]].map(([x, h]) => hill(`M${x - 11} ${T + 20}l5 ${-h - 10}h12l5 ${h + 10}z`, '#D8CDB8') + `<path d="M${x - 18} ${T - h - 8}l36 36M${x + 18} ${T - h - 8}l-36 36" stroke="${O}" stroke-width="4"/>`).join('');
  return '';
}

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

// 大島：一村 13 間＝三排各 4 間（中間留給河），第 13 間是河上的地標；底下一條花園放景物
const COLS = 4, ROW = 88, CANAL = 30, SCALE = .42, FIRST = 84, GARDEN = 70;
const canalAfter = size => Math.ceil(Math.ceil(size / COLS) / 2) - 1;
const rowY = (key, size, top, r) => top + FIRST + r * ROW + (key === 'jn' && r > canalAfter(size) ? CANAL : 0);
const COL_X = [60, 128, 262, 330];
const colX = (i, size) => size % COLS === 1 && i === size - 1 ? 195 : COL_X[i % COLS];

// ---------- 風景擺位：位置固定，蓋滿就是一整幅 ----------

/** 河的中線：從島頂一路蜿蜒到島底 */
function riverPath(key, top, bottom) {
  const {sway, step} = STREAM[key];
  let d = `M195 ${top}`;
  for (let y = top, k = 0; y < bottom; k++) {
    const next = Math.min(y + step, bottom);
    d += `Q${195 + (k % 2 ? -sway : sway)} ${(y + next) / 2} 195 ${next}`;
    y = next;
  }
  return d;
}

/**
 * 回傳 {ground: 畫在屋子下面的河, front: 其他景物}。n＝已有幾樣（依 DECORS 順序）。
 * fresh＝剛拿到第幾樣（從 0 起）：它會一件件長出來，旁邊有一群小人在種
 */
function scenery(key, size, T, B, n, fresh) {
  const kinds = DECORS[key], canal = key === 'jn' ? canalAfter(size) : -1;
  const gy = r => rowY(key, size, T, r) + 28; // 兩排屋子中間的空地
  const rows = [0, 1, 2].filter(r => r !== canal);
  const yard = B - 22; // 屋子下面的花園
  const edges = [[36, gy(0)], [354, gy(0)], [36, gy(1)], [354, gy(1)], [36, gy(2)], [354, gy(2)]];
  const spots = [
    null,
    edges,
    [[195, gy(rows[0])], [195, gy(rows[rows.length - 1])]],
    [[88, yard]],
    {hui: [[146, yard], [34, yard + 8], [358, yard + 8]], jn: [[195, gy(rows[1])], [146, yard + 4]], sk: [[148, yard], [356, yard + 4]]}[key] ?? [[146, yard + 4], [356, yard + 4]],
    [[258, yard + 4]],
    [[322, yard + 4]],
    key === 'jn' ? [[195, rowY(key, size, T, 0) + 4], [195, B - 40]] : HANGING.includes(key) ? (key === 'sk' || key === 'no' ? [[110, T + 36], [280, T + 36]] : [[195, gy(0)], [195, gy(2)]])
      : [[36, yard + 6]],
  ];
  const pop = (body, i, cls = 'pop') => i === fresh ? `<g class="${cls}">${body}</g>` : body;
  let ground = '', front = '';
  if (n > 0) {
    const d = riverPath(key, T + 3, B - 2), {w, fill} = STREAM[key];
    ground = `<g data-feature="${kinds[0].name}">${pop(`<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + 6}"/><path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}"/>`
      + `<path class="flow" d="${d}" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="10 34" opacity=".85"/>`, 0, 'pour')}</g>`;
  }
  for (let k = 1; k < n; k++) {
    front += `<g data-feature="${kinds[k].name}">${spots[k].map(([x, y], i) => {
      const body = kinds[k].draw(x, y);
      return k === fresh ? `<g class="pop" style="animation-delay:${(1 + i * .22).toFixed(2)}s">${body}</g>` : body;
    }).join('')}</g>`;
  }
  if (fresh !== null && fresh < n) {
    // 小人站在剛長出來的景物旁邊（河就沿著河岸排）
    const near = fresh === 0 ? [[170, gy(0)], [222, gy(1)], [168, gy(2)]] : spots[fresh].slice(0, 5);
    front += `<g class="planters">${near.map(([x, y], i) => `<g class="planter" style="animation-delay:${i * .15}s">${place(workerSvg(), x + (x > 300 ? -34 : 10), y - 30, 28, 35)}</g>`).join('')}</g>`;
    front += `<g class="focus-spot" transform="translate(${near[0][0]} ${near[0][1]})"><circle r="1" fill="none"/></g>`;
  }
  return {ground, front};
}

/** 大浮島：目前在蓋的村子（點進完工村子時也用它畫）。T＝草地頂端的 y；回傳 [圖形, 草地底的 y, 可以點的屋子位置] */
function mainIsland(island, T, fresh = null) {
  const {key, size, housesDone, partsDone, name} = island;
  const B = rowY(key, size, T, Math.ceil(size / COLS) - 1) + 56 + GARDEN;
  const d = B - 404; // 跟提案稿（島底 404）的位移
  let g = '';
  g += backdrop(key, T);
  // 島底的岩石、藤蔓、瀑布，再來是土邊、草地
  g += `<path d="M34 ${410 + d}Q58 ${470 + d} 118 ${500 + d}L148 ${546 + d}L172 ${522 + d}L195 ${590 + d}L218 ${524 + d}L242 ${548 + d}L270 ${498 + d}Q332 ${470 + d} 356 ${410 + d}Z" fill="var(--rock)" stroke="${O}" stroke-width="3.5" stroke-linejoin="round"/>`
    + `<path d="M70 ${450 + d}Q130 ${470 + d} 190 ${462 + d}M110 ${490 + d}Q170 ${500 + d} 260 ${486 + d}" fill="none" stroke="var(--rock-line)" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M88 ${470 + d}q-6 20 2 34M300 ${466 + d}q8 16 0 30" fill="none" stroke="#6FA85C" stroke-width="3" stroke-linecap="round"/>`
    + `<path d="M318 ${400 + d}h18v170h-18z" fill="url(#fall)"/><path d="M322 ${404 + d}v150M330 ${404 + d}v130" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="8 10"/>`
    + `<path d="M24 ${B - 32}Q28 ${B - 2} 90 ${B}H300Q362 ${B - 2} 366 ${B - 32}V${B - 8}Q362 ${B + 24} 300 ${B + 26}H90Q28 ${B + 24} 24 ${B - 8}Z" fill="var(--rim)" stroke="${O}" stroke-width="3.5"/>`
    + `<path d="M24 ${T + 56}Q30 ${T + 6} 120 ${T}H270Q360 ${T + 6} 366 ${T + 56}V${B - 32}Q362 ${B - 2} 300 ${B}H90Q28 ${B - 2} 24 ${B - 32}Z" fill="var(--grass-${key})" stroke="${O}" stroke-width="3.5"/>`
    + `<path d="M40 ${T + 70}Q40 ${T + 30} 120 ${T + 24}H160" fill="none" stroke="var(--grass-shine)" stroke-width="5" stroke-linecap="round"/>`;
  const view = scenery(key, size, T, B, sceneCount(island.village, housesDone), fresh);
  g += view.ground;
  // 各村的招牌風景
  if (key === 'hui') g += rapeClump(36, B - 6) + rapeClump(354, B - 6);
  if (key === 'jn') {
    const wy = rowY(key, size, T, canalAfter(size)) + 10;
    g += `<path d="M25 ${wy}H365V${wy + CANAL - 8}H25Z" fill="var(--water)" stroke="${O}" stroke-width="2.5"/>`
      + `<path d="M50 ${wy + 11}q8-5 16 0t16 0M170 ${wy + 9}q8-5 16 0t16 0" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>`
      + archBridge(117, wy + CANAL - 8, 40) + archBridge(273, wy + CANAL - 8, 40);
  }
  if (key === 'sk') g += sakura(40, B - 4, .6) + sakura(350, B - 4, .6);
  // 屋子：完工、施工中、空地。一排一排由上往下畫，前排會蓋住後排
  let marker = '';
  const spots = [];
  for (let i = 0; i < size; i++) {
    const x = colX(i, size), y = rowY(key, size, T, Math.floor(i / COLS));
    if (i < housesDone) { g += houseAt(key, PARTS.length, x, y, SCALE, i); spots.push({i, x, y}); }
    else if (i === housesDone) {
      g += `<ellipse class="pulse" cx="${x}" cy="${y - 3}" rx="30" ry="8" fill="none" stroke="#F2A93B" stroke-width="3"/>` + houseAt(key, partsDone, x, y, SCALE, i);
      marker = `<g class="bob">${place(workerSvg(), x + 18, y - 44, 34, 42)}</g>` + bubble(x, y - 50, `第${i + 1}間 ${partsDone}/7`);
      spots.push({i, x, y, now: true});
    } else g += houseAt(key, 0, x, y, SCALE);
  }
  g += view.front + marker;
  // 旗子：村名＋進度
  const label = `${name} ${housesDone}/${size}`, fw = tw(label, 13) + 34;
  g += `<g transform="translate(30 ${T - 50})"><path d="M6 0v44" stroke="${O}" stroke-width="5" stroke-linecap="round"/><path d="M6 0v44" stroke="#9A6A43" stroke-width="2.5"/>`
    + `<path d="M8 2h${fw}l-10 12 10 12H8z" fill="#F2A93B" stroke="${O}" stroke-width="2.8" stroke-linejoin="round"/>`
    + `<text x="${8 + (fw - 10) / 2}" y="19" text-anchor="middle" font-size="13" font-weight="900" fill="${O}">${label}</text></g>`;
  return [g, B, spots];
}

const tree = (x, y, s, green) => green
  ? `<g transform="translate(${x} ${y}) scale(${s})">${R(-3, -18, 6, 18, 2, '#8A5636', 'style="stroke-width:2.5"')}${blob([[0, -30, 13], [-10, -21, 9], [10, -21, 9]], '#6FB35A', 2.5)}</g>`
  : sakura(x, y, s);
const SMALL_W = 182;
const LAYER = 238, LAYER_SCALE = .8; // 完工村子一層一層往下疊
/** 小浮島的島身與迷你屋。mist＝霧裡的剪影。ox, oy＝草地左上角 */
function smallIslandBody({key, size}, ox, oy, mist) {
  const line = mist ? 'var(--mist-line)' : O;
  let g = '';
  if (key === 'sk' || key === 'ch' || key === 'no') g += mist
    ? `<path d="M${ox + 10} ${oy + 30}L${ox + 50} ${oy - 34}L${ox + 74} ${oy - 8}L${ox + 104} ${oy - 50}L${ox + 136} ${oy - 4}L${ox + 156} ${oy - 26}L${ox + 176} ${oy + 30}Z" fill="var(--mist-roof)" stroke="${line}" stroke-width="2.5" stroke-linejoin="round"/>`
    : mountains([[ox + 50, oy - 34, 40, oy + 26], [ox + 104, oy - 50, 46, oy + 26], [ox + 152, oy - 26, 34, oy + 26]]);
  g += `<path d="M${ox + 10} ${oy + 136}Q${ox + 26} ${oy + 184} ${ox + 66} ${oy + 210}L${ox + 86} ${oy + 244}L${ox + 106} ${oy + 210}Q${ox + 156} ${oy + 184} ${ox + 172} ${oy + 136}Z" fill="${mist ? 'var(--mist-rock)' : 'var(--rock)'}" stroke="${line}" stroke-width="3.2" stroke-linejoin="round"/>`
    + `<path d="M${ox} ${oy + 124}V${oy + 134}Q${ox + 4} ${oy + 146} ${ox + 46} ${oy + 148}H${ox + 136}Q${ox + 178} ${oy + 146} ${ox + 182} ${oy + 134}V${oy + 124}Z" fill="${mist ? 'var(--mist-rock)' : 'var(--rim)'}" stroke="${line}" stroke-width="3"/>`
    + `<path d="M${ox} ${oy + 34}Q${ox + 4} ${oy + 4} ${ox + 56} ${oy}H${ox + 126}Q${ox + 178} ${oy + 4} ${ox + 182} ${oy + 34}V${oy + 124}Q${ox + 178} ${oy + 140} ${ox + 136} ${oy + 142}H${ox + 46}Q${ox + 4} ${oy + 140} ${ox} ${oy + 124}Z" fill="${mist ? 'var(--mist-grass)' : `var(--grass-${key})`}" stroke="${line}" stroke-width="3.2"/>`;
  if (key === 'jn') g += `<path d="M${ox + 2} ${oy + 64}H${ox + 180}V${oy + 76}H${ox + 2}Z" fill="${mist ? 'var(--mist-roof)' : 'var(--water)'}"/>`;
  if (!mist) g += `<path d="M${ox + 92} ${oy + 2}q-8 34 0 68t0 70" fill="none" stroke="${O}" stroke-width="11"/><path d="M${ox + 92} ${oy + 2}q-8 34 0 68t0 70" fill="none" stroke="var(--water)" stroke-width="7"/>`;
  const gap = 30; // 一排 5 間
  for (let i = 0; i < size; i++) {
    const r = Math.floor(i / 5), c = i % 5;
    const y = oy + 40 + r * gap + (key === 'jn' && r >= 2 ? 12 : 0);
    g += miniHouse(key, ox + 25 + c * 32 + (r % 2 ? 8 : 0), y, .22, i, mist);
  }
  if (!mist && key === 'hui') g += `<g fill="#F7D23E" stroke="${O}" stroke-width="1.5">${[16, 60, 120, 166].map(x => `<circle cx="${ox + x}" cy="${oy + 130}" r="4"/>`).join('')}</g>`;
  if (!mist) g += [[10, 134], [34, 140], [150, 140], [172, 132]].map(([x, y], i) => tree(ox + x, oy + y, .4, key !== 'sk' && i % 2)).join('');
  return g;
}

/** 一層小浮島：島和說明牌左右分開放（不互相壓到），一層左、一層右 */
function layer(island, oy, flip) {
  const {village, name, country, size, status} = island;
  const ix = flip ? 232 : 12, cx = flip ? 118 : 272, locked = status === 'locked';
  let body = smallIslandBody(island, 0, 0, locked);
  if (locked) for (const [x, y, s] of [[-4, 40, 2], [96, 72, 1.7], [20, 104, 2.2]]) body += `<path transform="translate(${x} ${y}) scale(${s})" d="${CLOUD}" fill="var(--mist-wisp)"/>`;
  const art = `<g class="${locked ? 'mist' : 'layer'}" transform="translate(${ix} ${oy + 42}) scale(${LAYER_SCALE})">${body}</g>`;
  const title = `第 ${village} 村・${name}`;
  return art + (locked ? chip(cx, oy + 90, 'lock', title, `${country}・蓋完上一村解鎖`) : chip(cx, oy + 90, 'done', title, `${country}・${size} 間完工`));
}

const STARS = [[24, 20], [70, 44], [118, 14], [196, 28], [238, 54], [300, 62], [152, 50], [350, 24], [40, 300], [360, 340], [20, 620], [370, 700], [200, 120]];

/**
 * 整張浮島地圖。list＝city.js 的 islands(count)。
 * 最上面是施工中的大島，往下先露出下一村（霧裡），再把完工的村子由新到舊一層層疊上去，沒有上限。
 * 回傳 {markup, width, height, spots, doors}
 */
export function skyMap(list, {fresh = null} = {}) {
  const cur = list.find(i => i.status === 'now');
  const below = [...list.filter(i => i.status === 'locked'), ...list.filter(i => i.status === 'done').reverse()];
  const [main, B, spots] = mainIsland(cur, MAP_TOP, fresh);
  const doors = [];
  const S0 = B + 168;
  let art = '', ropes = rope(`M30 ${B + 20}Q6 ${S0 + 60} 40 ${S0 + 90}`) + rope(`M360 ${B + 20}Q384 ${S0 + 60} 350 ${S0 + 90}`);
  below.forEach((island, i) => {
    const oy = S0 + i * LAYER, ix = i % 2 ? 232 : 12;
    art += layer(island, oy, i % 2);
    if (island.status === 'done') doors.push({island, x: 8, y: oy, w: 374, h: LAYER - 6});
    if (i < below.length - 1) ropes += rope(`M${ix + 73} ${oy + 200}Q195 ${oy + 250} ${i % 2 ? 85 : 305} ${oy + LAYER + 80}`);
  });
  const H = S0 + below.length * LAYER + 30;
  const decor = `<defs><linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6F2"/><stop offset="1" stop-color="#BFE6F2" stop-opacity="0"/></linearGradient></defs>`
    + `<g fill="var(--star)">${STARS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>`
    + cloud(-14, MAP_TOP - 16, .9) + cloud(320, S0 - 44, .9) + cloud(170, H - 44, .8);
  return {markup: svg(`0 0 390 ${H}`, decor + ropes + art + main, 'sky-map'), width: 390, height: H, spots, doors};
}

/** 點進一座完工的村子：整座島的大圖（全套風景） */
export function villageMap(island) {
  const [main, B, spots] = mainIsland(island, 110);
  const H = B + 200;
  const decor = `<defs><linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6F2"/><stop offset="1" stop-color="#BFE6F2" stop-opacity="0"/></linearGradient></defs>` + cloud(300, 66, 1.1) + cloud(-10, 90, .9);
  return {markup: svg(`0 0 390 ${H}`, decor + main, 'sky-map'), width: 390, height: H, spots};
}
export const skyMapSvg = list => skyMap(list).markup;
/** 地圖上一間屋子的可點範圍（SVG 座標） */
export const SPOT = {w: 64, h: 84, up: 72};
const MAP_TOP = 200; // 大島草地頂端；上面留給總覽（320px 時總覽會折成好幾行）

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

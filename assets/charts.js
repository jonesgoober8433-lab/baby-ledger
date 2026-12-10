// 健檢的統計圖表：上半部是整理資料（可在 node 測），下半部畫成 SVG／DOM 放進全螢幕視窗。
// 每個數字都直接寫在畫面上，不靠滑鼠停留；顏色之外一定有文字或編號。
import {EXPENSE_CATEGORIES} from './calc.js';
import {h, phrases} from './dom.js';
import {money} from './format.js';

// ---------- 可在 node 測的部分 ----------

const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const positive = v => Math.max(0, num(v));
const total = (list, pick) => list.reduce((sum, x) => sum + num(pick(x)), 0);
const portion = (v, max) => max > 0 ? Math.min(1, positive(v) / max) : 0;

export const share = v => {
  const n = positive(v);
  return n > 0 && n < 0.005 ? '<1%' : `${Math.round(n * 100)}%`;
};

export function expenseSlices(byCategory) {
  const list = EXPENSE_CATEGORIES.map((name, i) => ({n: i + 1, name, value: positive(byCategory[name])}))
    .filter(s => s.value > 0);
  const sum = total(list, s => s.value);
  let start = 0;
  return {total: sum, slices: list.map(s => {
    const slice = {...s, share: s.value / sum, start};
    start += slice.share;
    return slice;
  })};
}

/** recorded：這個月有收入、支出或儲蓄投資（只存錢的月份也算有紀錄） */
export function monthBars({months}) {
  const max = Math.max(0, ...months.flatMap(m => [positive(m.incomeTotal), positive(m.expenseTotal)]));
  const list = months.map((m, i) => {
    const [income, expense, saving] = [m.incomeTotal, m.expenseTotal, m.saving].map(num);
    return {month: i + 1, income, expense, saving, recorded: Boolean(income || expense || saving),
      incomeW: portion(income, max), expenseW: portion(expense, max)};
  });
  return {empty: !list.some(m => m.recorded), months: list};
}

export function needWant({need, want}) {
  const list = [['必要', positive(need)], ['想要', positive(want)]];
  const sum = total(list, p => p[1]);
  return {total: sum, parts: list.map(([label, value]) => ({label, value, share: sum ? value / sum : 0}))};
}

// 順序跟 health.js 的 indicatorRows 一樣：[indicators 的欄位, 下限, 上限]
const REFS = [['savingRate', 0.2, null], ['needRatio', null, 0.5], ['wantRatio', null, 0.3], ['insTaxRatio', null, 0.15],
  ['freedom', 1, null], ['emergencyMonths', 3, 6], ['debtRatio', null, 0.3]];

export function gauges(raw, rows) {
  return REFS.map(([key, low, high], i) => {
    const months = key === 'emergencyMonths';
    const value = Number.isFinite(raw[key]) ? raw[key] : null;
    // 刻度：至少是參考值的兩倍，最多四倍；再大就滿格並標「超出刻度」
    const mark = high ?? low;
    const axis = Math.max(mark * 2, Math.min(value ?? 0, mark * 4));
    // 照畫面顯示的位數判斷，才不會看到「20%」卻說沒達標
    // （health.js：個月是 toFixed(1)，百分比是 Math.round(v * 100)）
    const seen = value === null ? null : months ? Number(value.toFixed(1)) : Math.round(value * 100) / 100;
    const status = seen === null ? 'none'
      : low !== null && seen < low ? 'low'
      : high !== null && seen > high ? (low === null ? 'high' : 'above')
      : 'good';
    return {...rows[i], status, width: portion(value, axis), over: value !== null && value > axis,
      from: (low ?? 0) / axis, to: (high ?? axis) / axis};
  });
}

/** assetLabels：[[欄位, 名稱]]。年末有填就看年末（指標也是用年末），否則看年初 */
export function balanceParts(finance, assetLabels) {
  const filled = when => Object.values(finance.assets[when] ?? {}).some(v => num(v))
    || (finance.liabilities[when] ?? []).some(d => num(d.remaining))
    || (finance.savings[when] ?? []).some(c => num(c.amount));
  const when = filled('end') ? 'end' : 'start';
  const cash = total(finance.savings[when] ?? [], c => num(c.amount) * num(c.rate));
  const assets = [...assetLabels.map(([key, label]) => [label, finance.assets[when]?.[key]]), ['存款（換算台幣）', cash]]
    .map(([label, value]) => ({label, value: positive(value)})).filter(x => x.value);
  const debts = (finance.liabilities[when] ?? []).map(d => ({label: String(d.kind), value: positive(d.remaining)}))
    .filter(x => x.value);
  const assetTotal = total(assets, x => x.value), debtTotal = total(debts, x => x.value);
  const max = Math.max(0, ...[...assets, ...debts].map(x => x.value));
  const sized = (list, sum) => list.map(x => ({...x, share: x.value / sum, width: portion(x.value, max)}));
  return {when, assets: sized(assets, assetTotal), debts: sized(debts, debtTotal), assetTotal, debtTotal,
    net: assetTotal - debtTotal, empty: !assets.length && !debts.length};
}

export function goalBars(goals, names) {
  return names.flatMap(([name, icon]) => {
    const goal = goals.find(g => g.name === name);
    const [target, saved, monthly] = [goal?.target, goal?.saved, goal?.monthly].map(positive);
    if (!target && !saved && !monthly) return [];
    const rate = target ? saved / target : null;
    return [{name, icon, target, saved, rate, width: portion(saved, target)}];
  });
}

// ---------- 畫面 ----------

const pct = v => `${(v * 100).toFixed(2)}%`;

function svg(tag, props, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(props || {})) el.setAttribute(key, value);
  el.append(...children.flat());
  return el;
}

const card = (title, ...children) => h('section', {class: 'card chart'}, h('h3', null, title), ...children);
const nothing = (...hint) => h('div', {class: 'chart-none'},
  h('strong', null, '還沒有資料'), h('p', {class: 'note'}, ...phrases(...hint)));

const track = (width, tone) => h('span', {class: 'track', 'aria-hidden': 'true'},
  width > 0 && h('span', {class: `fill ${tone}`, style: `width:${pct(width)}`}));

/** 名稱在左、數字在右、下面一條長條 */
const barRow = (label, value, width, tone, note) => h('li', {class: 'bar-row'},
  h('span', {class: 'bar-head'}, h('span', null, label), h('strong', null, value)),
  track(width, tone),
  note && h('small', null, note));

function donut(summary) {
  const {total: sum, slices} = expenseSlices(summary.total.byCategory);
  if (!sum) return card('支出類別', nothing('記下第一筆支出，', '這裡就會出現'));
  const gap = slices.length > 1 ? 0.6 : 0; // 切片之間留一點底色
  const ring = slices.map(s => svg('circle', {cx: 100, cy: 100, r: 70, pathLength: 100, class: `slice s${s.n}`,
    'stroke-dasharray': `${Math.max(0.2, s.share * 100 - gap)} 100`, 'stroke-dashoffset': -s.start * 100,
    transform: 'rotate(-90 100 100)'}));
  const numbers = slices.filter(s => s.share >= 0.06).map(s => {
    const angle = (s.start + s.share / 2) * 2 * Math.PI;
    return svg('text', {x: 100 + 70 * Math.sin(angle), y: 100 - 70 * Math.cos(angle), class: 'slice-no'}, String(s.n));
  });
  const amount = money(sum);
  return card('支出類別',
    svg('svg', {viewBox: '0 0 200 200', class: 'donut', role: 'img', 'aria-label': `支出合計 ${amount}，各類別見下方清單`},
      ring, numbers,
      svg('text', {x: 100, y: 88, class: 'donut-label'}, '支出合計'),
      svg('text', {x: 100, y: 114, class: 'donut-total', style: `font-size:${Math.min(24, 170 / amount.length)}px`}, amount)),
    h('ul', {class: 'legend'}, slices.map(s => h('li', null,
      h('span', {class: `key s${s.n}`}, String(s.n)),
      h('span', {class: 'legend-name'}, s.name),
      h('span', {class: 'legend-value'}, h('strong', null, money(s.value)), h('small', null, share(s.share)))))));
}

function monthly(summary) {
  const {empty, months} = monthBars(summary);
  if (empty) return card('每月收入與支出', nothing('記下收入或支出，', '這裡就會出現'));
  const line = (label, value, width, tone) => [
    h('span', {class: 'm-kind'}, label), track(width, tone), h('span', {class: 'm-value'}, money(value))];
  return card('每月收入與支出',
    h('p', {class: 'note'}, ...phrases('「收」是收入，', '「支」是支出')),
    h('div', {class: 'month-bars'}, months.flatMap(m => !m.recorded
      ? h('span', {class: 'm-name m-none'}, `${m.month} 月・沒有紀錄`)
      : [h('strong', {class: 'm-name'}, `${m.month} 月`),
        ...line('收', m.income, m.incomeW, 'in'), ...line('支', m.expense, m.expenseW, 'out'),
        m.saving > 0 && h('small', {class: 'm-save'}, `另有儲蓄投資 ${money(m.saving)}`)])));
}

function ratio(summary) {
  const {total: sum, parts} = needWant(summary.total);
  if (!sum) return card('必要與想要', nothing('支出有分', '必要或想要，', '這裡就會出現'));
  const tones = ['in', 'out'];
  return card('必要與想要',
    h('div', {class: 'split', 'aria-hidden': 'true'},
      parts.map((p, i) => p.value > 0 && h('span', {class: tones[i], style: `flex-grow:${p.share}`}, p.share >= 0.15 && p.label))),
    h('ul', {class: 'legend'}, parts.map((p, i) => h('li', null,
      h('span', {class: `key ${tones[i]}`}, p.label[0]),
      h('span', {class: 'legend-name'}, p.label),
      h('span', {class: 'legend-value'}, h('strong', null, money(p.value)), h('small', null, share(p.share)))))));
}

const STATUS = {good: '✓ 達標', low: '！偏低', high: '！偏高', above: '↑ 高於參考'};

function health(list) {
  if (list.every(g => g.status === 'none')) return card('指標對照健康參考', nothing('記下收入和支出，', '這裡就會出現'));
  return card('指標對照健康參考',
    h('p', {class: 'note'}, ...phrases('斜線區是', '健康範圍')),
    h('ul', {class: 'bars'}, list.map(g => h('li', {class: 'bar-row'},
      h('span', {class: 'bar-head'}, h('span', null, g.label), h('strong', null, g.status === 'none' ? '還沒有資料' : g.text)),
      g.status !== 'none' && h('span', {class: 'track gauge', 'aria-hidden': 'true'},
        h('span', {class: 'zone', style: `left:${pct(g.from)};width:${pct(g.to - g.from)}`}),
        h('span', {class: 'fill in', style: `width:${pct(g.width)}`})),
      h('span', {class: 'bar-foot'},
        h('small', null, `健康 ${g.ref}`),
        g.status !== 'none' && h('small', {class: `status ${g.status}`}, STATUS[g.status] + (g.over ? '・超出刻度' : '')))))));
}

function balance(finance, assetLabels) {
  const b = balanceParts(finance, assetLabels);
  if (b.empty) return card('資產與負債', nothing('在「資產、負債、存款」', '填上數字，', '這裡就會出現'));
  const rows = (list, tone) => list.length
    ? h('ul', {class: 'bars'}, list.map(x => barRow(x.label, money(x.value), x.width, tone, `佔 ${share(x.share)}`)))
    : h('p', {class: 'note'}, '沒有填');
  const sum = (label, value) => h('p', {class: 'sum-line'}, h('span', null, label), h('strong', null, money(value)));
  return card('資產與負債',
    h('p', {class: 'note'}, ...phrases(b.when === 'end' ? '年末的數字' : '年末還沒填，', b.when === 'end' ? '' : '先看年初')),
    h('h4', null, '資產'), rows(b.assets, 'in'), sum('資產總計', b.assetTotal),
    h('h4', null, '負債'), rows(b.debts, 'out'), sum('負債總計', b.debtTotal),
    sum('淨資產', b.net),
    b.net < 0 && h('p', {class: 'note'}, ...phrases('目前負債', '比資產多')));
}

function goals(finance, names) {
  const list = goalBars(finance.goals, names);
  if (!list.length) return card('目標基金進度', nothing('在「目標基金」', '填上金額，', '這裡就會出現'));
  return card('目標基金進度', h('ul', {class: 'bars'}, list.map(g => barRow(
    `${g.icon} ${g.name}`, g.rate === null ? '—' : share(g.rate), g.width, 'goal-fill',
    g.rate === null ? `已累積 ${money(g.saved)}・還沒填目標金額`
      : `已累積 ${money(g.saved)}／目標 ${money(g.target)}${g.rate >= 1 ? '・已達成' : ''}`))));
}

/**
 * 「看圖表」按鈕＋視窗。用瀏覽器內建的 dialog：Esc 可關、後面的頁面點不到也 Tab 不到。
 * data() 回傳目前畫面上的數字（含還沒存完的）。回傳 {button, dialog, redraw}
 */
export function createCharts(data, yearNav) {
  const body = h('div', {class: 'stack'});
  const draw = () => {
    const {year, summary, finance, raw, rows, assetLabels, goalNames} = data();
    body.replaceChildren(
      donut(summary), monthly(summary), ratio(summary), health(gauges(raw, rows)),
      balance(finance, assetLabels), goals(finance, goalNames),
      h('p', {class: 'note'}, ...phrases('資產負債和目標基金', '不分年度')));
    dialog.setAttribute('aria-label', `${year} 年統計圖表`);
  };
  const close = h('button', {type: 'button', class: 'icon-btn', 'aria-label': '關閉圖表', onclick: () => dialog.close()}, '✕');
  const scroller = h('div', {class: 'charts-body'}, yearNav, body);
  const dialog = h('dialog', {class: 'charts'},
    h('div', {class: 'charts-top'}, h('h2', null, '統計圖表'), close), scroller);
  // 只有「按下和放開都在視窗外」才關，選字滑出去不算
  let outside = false;
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog; });
  dialog.addEventListener('click', event => { if (outside && event.target === dialog) dialog.close(); });
  const button = h('button', {type: 'button', class: 'btn', onclick: () => {
    draw();
    dialog.showModal();
    scroller.scrollTop = 0;
    close.focus({preventScroll: true});
  }}, '📊 看圖表');
  dialog.addEventListener('close', () => button.focus({preventScroll: true}));
  return {button, dialog, redraw: () => { if (dialog.open) draw(); }};
}

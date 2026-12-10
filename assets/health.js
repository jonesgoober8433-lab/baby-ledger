// 財務健檢：固定支出、月預算、資產負債存款、目標基金、指標、年度統計。公式在 calc.js。
// 打字時只更新算出來的數字，不重畫輸入框；存檔失敗的內容留著重送。
// renderHealth 後台也用（readOnly：不能改、絕不寫入）。
import {emptyFinance, yearSummary, indicators, netWorth, goalStats, changeFixed,
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, SAVING_CATEGORY, TYPES} from './calc.js';
import {taipeiDate} from './city.js';
import {createCharts} from './charts.js';
import {h, phrases, needsOnline, setOff, offlineNote} from './dom.js';
import {money} from './format.js';
import {toast} from './record.js';

// 常見品項：[品項, 週期月數, 歸屬類別, 類型, 繳費方式]
const COMMON = [
  ['壽險保費', 12, '☂️ 保險', '必要', '信用卡扣款'],
  ['醫療險保費', 12, '☂️ 保險', '必要', '信用卡扣款'],
  ['汽車保險', 12, '☂️ 保險', '必要', '信用卡扣款'],
  ['機車保險', 12, '☂️ 保險', '必要', '信用卡扣款'],
  ['房屋稅／地價稅', 12, '🧾 稅賦', '必要', '現金'],
  ['汽機車定期保養', 6, '🏠 生活', '必要', '信用卡扣款'],
  ['房租／房貸', 1, '🏠 生活', '必要', '自動扣款'],
  ['水電瓦斯網路', 1, '🏠 生活', '必要', '信用卡扣款'],
  ['手機電信費', 1, '🏠 生活', '必要', '信用卡扣款'],
  ['影音／雲端訂閱', 1, '🛍️ 消費', '想要', '信用卡扣款'],
  ['健身房', 1, '🛍️ 消費', '想要', '信用卡扣款'],
  ['孝親費', 1, '🧧 孝親', '必要', '自動匯款'],
  ['定期定額投資', 1, SAVING_CATEGORY, '儲蓄', '自動扣款'],
  ['信用貸款轉投資還款', 1, '🏦 貸款', '必要', '自動扣款'],
];
const CYCLES = [[1, '每月'], [6, '每半年'], [12, '每年']];
const ASSETS = [['realEstate', '房地產', false], ['fund', '有價證券（基金）', true], ['stock', '有價證券（股票）', true],
  ['policy', '有價證券（保單）', false], ['car', '汽車', false], ['metal', '貴金屬', false]];
const DEBTS = ['住房抵押貸款', '教育貸款', '購車貸款', '信用卡剩餘總額', '信用貸款', '保單借款', '其他負債'];
const DEBT_FIELDS = [['total', '貸款總額'], ['remaining', '剩餘總額'], ['periodsLeft', '剩餘期數（月）'],
  ['monthly', '每月應繳'], ['rate', '年利率（%）']];
const RATES = {'台幣': 1, '日幣': 0.2, '美元': 32.1, '歐元': 36.67};
const GOALS = [['退休金', '🏖️'], ['子女教育', '🎓'], ['購屋頭期款', '🏠'], ['旅遊', '✈️']];

// ---------- 可在 node 測的部分 ----------

/** 健檢的數字欄位：空白當 0、可以是小數；不是數字回 null（記帳用的 parseAmount 不收 0，這裡不能用） */
export function parseFigure(s) {
  const text = String(s).normalize('NFKC').replaceAll(',', '').trim();
  if (!text) return 0;
  if (!/^(\d+(\.\d{0,6})?|\.\d{1,6})$/.test(text)) return null;
  const n = Number(text);
  return n < 1e12 ? n : null;
}

const percent = v => v === null ? '—' : `${Math.round(v * 100)}%`;
const months = v => v === null ? '—' : `${v.toFixed(1)} 個月`;

/** 7 項指標（原表第 8 項「資料檢查」由程式保證，不顯示） */
export function indicatorRows(year, finance) {
  const i = indicators(year, finance);
  return [
    ['儲蓄率', '儲蓄投資 ÷ 收入', percent(i.savingRate), '20% 以上'],
    ['必要支出佔收入', '', percent(i.needRatio), '50% 以內'],
    ['想要支出佔收入', '', percent(i.wantRatio), '30% 以內'],
    ['保險與稅金佔收入', '', percent(i.insTaxRatio), '15% 以內'],
    ['財富自由度', '被動收入 ÷ 支出', percent(i.freedom), '100% 以上'],
    ['緊急預備金', '可以撐幾個月', months(i.emergencyMonths), '3～6 個月'],
    ['負債比率', '月還款 ÷ 月收入', percent(i.debtRatio), '30% 以內'],
  ].map(([label, how, text, ref]) => ({label, how, text, ref}));
}

// ----- 快速健檢：只填兩格，資料放在詳細版原本的欄位裡 -----

export const QUICK_DEBT = '快速填寫';
const emptyDebt = kind => ({kind, total: 0, remaining: 0, periodsLeft: 0, monthly: 0, rate: 0, note: ''});

/** 詳細版有填就以詳細版為準（fromDetail），快速那格只顯示總額 */
export function quickValues(finance) {
  const asset = finance.assets.end, cash = finance.savings.end;
  const total = list => list.reduce((sum, x) => sum + (x || 0), 0);
  const detail = finance.liabilities.end.filter(d => d.kind !== QUICK_DEBT && (d.monthly || d.remaining));
  return {
    liquid: total([asset.fund, asset.stock, ...cash.map(c => c.amount * c.rate)]),
    liquidFromDetail: Boolean(asset.fund || asset.stock || cash.some(c => c.currency !== '台幣' && c.amount)),
    debt: total((detail.length ? detail : finance.liabilities.end).map(d => d.monthly)),
    debtFromDetail: detail.length > 0,
  };
}

export function setQuickLiquid(finance, amount) {
  const cash = finance.savings.end.find(c => c.currency === '台幣');
  if (cash) cash.amount = amount;
  else finance.savings.end.push({currency: '台幣', amount, rate: 1});
}

export function setQuickDebt(finance, monthly) {
  const list = finance.liabilities.end;
  const rest = list.filter(d => d.kind !== QUICK_DEBT);
  finance.liabilities.end = quickValues(finance).debtFromDetail ? rest : [...rest, {...emptyDebt(QUICK_DEBT), monthly}];
}

/**
 * 自動存檔：queue 後等一下合併送出，一次只送一個；失敗的留著下次一起送。
 * onState('saving' | 'saved' | 'error', error)
 */
export function createSaver(save, {delay = 600, target = globalThis} = {}) {
  let dirty = {}, sending = null, running = null, timer;
  const waiting = () => Object.keys(dirty).length > 0;

  async function drain() {
    while (waiting()) {
      sending = structuredClone(dirty);
      dirty = {};
      saver.onState('saving');
      try { await save(sending); }
      catch (error) {
        dirty = {...sending, ...dirty};
        sending = null;
        saver.onState('error', error);
        return false;
      }
      sending = null;
    }
    saver.onState('saved');
    return true;
  }

  const saver = {
    onState: () => {},
    /** 還沒存進去的內容 */
    pending: () => structuredClone({...sending, ...dirty}),
    queue(key, value) {
      dirty[key] = value;
      clearTimeout(timer);
      timer = setTimeout(() => saver.flush(), delay);
      saver.onState('saving');
    },
    flush() {
      clearTimeout(timer);
      if (!running && !waiting()) return Promise.resolve(true);
      running ??= drain().finally(() => { running = null; });
      return running;
    },
  };
  // 斷網存失敗的，網路回來就自己重送
  target.addEventListener?.('online', () => saver.flush());
  return saver;
}

// 離開分頁後還沒存完的內容要留著，所以存檔器跟著 store＋uid，不跟著畫面
const savers = new WeakMap();

function saverFor(store, uid) {
  if (!savers.has(store)) savers.set(store, new Map());
  const byUid = savers.get(store);
  if (!byUid.has(uid)) {
    const saver = createSaver(partial => store.saveFinance(uid, partial));
    globalThis.addEventListener?.('pagehide', () => saver.flush());
    globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) saver.flush(); });
    globalThis.addEventListener?.('beforeunload', event => {
      if (!Object.keys(saver.pending()).length) return;
      saver.flush();
      event.preventDefault();
    });
    byUid.set(uid, saver);
  }
  return byUid.get(uid);
}

// ---------- 畫面 ----------

let serial = 0;
const isMonth = text => /^20\d\d-(0[1-9]|1[0-2])$/.test(text);

export async function renderHealth(el, store, uid, {readOnly = false} = {}) {
  const saver = readOnly ? null : saverFor(store, uid);
  const thisMonth = taipeiDate(Date.now()).slice(0, 7);
  let year = Number(thisMonth.slice(0, 4));
  let finance, entries;

  el.replaceChildren(h('h1', null, '財務健檢'), h('p', {class: 'note'}, '讀取中…'));
  const retry = () => h('button', {type: 'button', class: 'btn ghost', onclick: () => renderHealth(el, store, uid, {readOnly})}, '再試一次');
  const loadMonths = async y => {
    const keys = Array.from({length: 12}, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
    const lists = await Promise.all(keys.map(ym => store.getMonth(uid, ym)));
    return Object.fromEntries(keys.map((ym, i) => [ym, lists[i]]));
  };
  try {
    await saver?.flush();
    const [saved, loaded] = await Promise.all([store.getFinance(uid), loadMonths(year)]);
    // 新裝置離線、也沒有暫存：不知道雲端填了什麼，不畫輸入框（改了會蓋掉雲端的資料）
    if (saved.offline) {
      el.replaceChildren(h('h1', null, '財務健檢'),
        h('p', {class: 'msg bad', role: 'alert'}, ...phrases('第一次在這台裝置', '打開健檢，', '要先連上網路')),
        h('p', {class: 'note'}, ...phrases('連上後按「再試一次」，', '讀到你的資料才能修改')),
        retry());
      return;
    }
    const {offline: _ignored, ...known} = saved;
    finance = {...emptyFinance(), ...known, ...saver?.pending()};
    entries = loaded;
  } catch (error) {
    el.replaceChildren(h('h1', null, '財務健檢'), h('p', {class: 'msg bad'}, error.message), retry());
    return;
  }

  // 算出來的數字：每次有改就重跑這些，輸入框不動
  const outputs = [];
  const refresh = () => outputs.forEach(update => update());
  const live = (node, text, list = outputs) => {
    const update = () => { node.textContent = text(); };
    list.push(update);
    update();
    return node;
  };

  /** 同一個數字有兩個輸入框時，另一邊改了這邊跟著換（正在打字的不動） */
  const mirror = (input, value) => outputs.push(() => {
    if (globalThis.document?.activeElement !== input) input.value = value() ? String(value()) : '';
  });

  const commit = key => {
    if (readOnly) return;
    saver.queue(key, finance[key]);
    refresh();
  };

  // ----- 輸入框 -----

  // 能改的欄位和按鈕：後台一律停用；客戶沒網路時停用（打好的字留著，網路回來就能改）
  const editable = control => {
    if (readOnly) control.disabled = true;
    else needsOnline(control);
    return control;
  };
  /** 因為別的原因不能改（例如儲蓄類型固定、台幣匯率） */
  const lock = (control, off) => {
    if (readOnly) control.disabled = true;
    else setOff(control, off);
  };

  function field(label, control, extra) {
    const id = `health-${++serial}`;
    control.id = id;
    editable(control);
    return h('div', {class: 'field'}, h('label', {for: id}, label), control, extra);
  }

  /** 數字欄位。打的不是數字就標紅、不覆蓋原本的值；positive：空白和 0 也不收 */
  function figure(label, value, set, {positive = false} = {}) {
    const input = h('input', {type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0'});
    input.value = value || positive ? String(value) : '';
    const warn = h('small', {class: 'warn', role: 'alert'});
    input.addEventListener('input', () => {
      const n = parseFigure(input.value);
      const problem = n === null ? '只能填數字' : positive && !n ? '要大於 0' : '';
      input.setAttribute('aria-invalid', String(Boolean(problem)));
      warn.textContent = problem && `${problem}，這格還沒存`;
      if (!problem) set(n);
    });
    input.addEventListener('change', () => saver?.flush());
    return field(label, input, warn);
  }

  function text(label, value, set, placeholder = '') {
    const input = h('input', {type: 'text', maxlength: '60', autocomplete: 'off', placeholder});
    input.value = value ?? '';
    input.addEventListener('input', () => set(input.value));
    input.addEventListener('change', () => saver?.flush());
    return field(label, input);
  }

  function select(label, value, options, set) {
    const input = h('select', null, options.map(([v, name]) => h('option', {value: String(v)}, name)));
    input.value = String(value);
    input.addEventListener('change', () => { set(input.value); saver?.flush(); });
    return field(label, input);
  }

  /** 'YYYY-MM'；打到一半不套用。optional 才能清成空白；check 回傳不能套用的原因 */
  function month(label, value, set, {optional = false, check = () => ''} = {}) {
    const input = h('input', {type: 'month', placeholder: 'YYYY-MM', min: '2000-01', max: '2099-12'});
    input.value = value ?? '';
    const warn = h('small', {class: 'warn', role: 'alert'});
    input.addEventListener('input', () => {
      const v = input.value.trim();
      const problem = isMonth(v) || (optional && !v) ? check(v) : '月份格式像 2026-01';
      input.setAttribute('aria-invalid', String(Boolean(problem)));
      warn.textContent = problem && `${problem}，這格還沒存`;
      if (!problem) set(v);
    });
    input.addEventListener('change', () => saver?.flush());
    return field(label, input, warn);
  }

  const section = (title, open, ...children) => h('details', {class: 'card fold', open},
    h('summary', null, h('h2', null, title)), ...children);
  const grid = (...children) => h('div', {class: 'grid2'}, ...children);
  const sumLine = (label, value, list) => h('p', {class: 'sum-line'},
    h('span', null, label), live(h('strong'), value, list));

  // ----- 固定支出 -----

  const fixedList = h('div', {class: 'stack'});
  let fixedOutputs = [];
  const fresh = new Set(); // 這次剛加的：金額直接改
  const active = f => f.startMonth <= thisMonth && (!f.endMonth || thisMonth <= f.endMonth);
  const average = f => f.cycleMonths ? f.amount / f.cycleMonths : 0;
  const monthlyFixed = () => finance.fixed.filter(active).reduce((total, f) => total + average(f), 0);
  outputs.push(() => fixedOutputs.forEach(update => update()));

  function renderFixed(openId) {
    fixedOutputs = [];
    fixedList.replaceChildren(...finance.fixed.length
      ? finance.fixed.map(f => fixedCard(f, f.id === openId))
      : [h('p', {class: 'note'}, '還沒有固定支出')]);
  }

  function fixedCard(f, open) {
    const set = (key, value) => { f[key] = value; commit('fixed'); };
    const title = live(h('span', {class: 'item-name'}), () => f.name || '（未命名）', fixedOutputs);
    const info = live(h('small'), () => `每月 ${money(average(f))}`
      + (f.endMonth && f.endMonth < thisMonth ? '・已結束' : f.startMonth > thisMonth ? '・還沒開始' : ''), fixedOutputs);

    const typeBox = select('類型', f.type, TYPES.map(t => [t, t]), v => set('type', v));
    const typeInput = typeBox.querySelector('select');
    const lockType = () => lock(typeInput, f.category === SAVING_CATEGORY);
    lockType();
    const category = select('歸屬類別', f.category, [...EXPENSE_CATEGORIES, SAVING_CATEGORY].map(c => [c, c]), v => {
      if (v === SAVING_CATEGORY) f.type = '儲蓄';
      else if (f.category === SAVING_CATEGORY) f.type = '必要';
      f.category = v;
      typeInput.value = f.type;
      lockType();
      commit('fixed');
    });

    // 已經算進過去月份的金額和週期不能直接蓋掉，要選從哪個月起改
    const direct = readOnly || fresh.has(f.id) || f.startMonth >= thisMonth;
    const amount = direct
      ? figure('每期金額', f.amount, n => set('amount', n))
      : changer(f);
    const cycle = select('週期', f.cycleMonths, cycleOptions(f), v => set('cycleMonths', Number(v)));
    if (!direct) lock(cycle.querySelector('select'), true);
    let armed = false;
    const remove = !readOnly && editable(h('button', {type: 'button', class: 'btn danger', onclick: () => {
      if (!armed) {
        armed = true;
        remove.textContent = '再按一次，確定刪除';
        return;
      }
      finance.fixed = finance.fixed.filter(x => x.id !== f.id);
      commit('fixed');
      saver.flush();
      renderFixed();
    }}, '刪除這項'));

    return h('details', {class: 'item', open},
      h('summary', null, title, info),
      h('div', {class: 'stack'},
        text('品項', f.name, v => set('name', v)),
        amount,
        grid(
          cycle,
          category,
          typeBox,
          text('繳費方式', f.method, v => set('method', v)),
          month('起始月', f.startMonth, v => set('startMonth', v),
            {check: v => f.endMonth && v > f.endMonth ? '起始月不能晚於結束月' : ''}),
          month('結束月（可空白）', f.endMonth, v => set('endMonth', v || null),
            {optional: true, check: v => v && v < f.startMonth ? '結束月不能早於起始月' : ''}),
          text('扣款時間', f.chargeNote, v => set('chargeNote', v), '例：每月 5 日'),
          text('到期時間', f.dueNote, v => set('dueNote', v))),
        !readOnly && h('p', {class: 'note'}, ...phrases('改歸屬類別、類型、', '起始月、結束月，', '過去月份會一起改')),
        !readOnly && h('p', {class: 'note'}, ...phrases('不再繳了請填結束月；', '刪除會連過去月份一起拿掉')),
        remove));
  }

  const cycleOptions = f => CYCLES.some(([n]) => n === f.cycleMonths)
    ? CYCLES : [...CYCLES, [f.cycleMonths, `每 ${f.cycleMonths} 個月`]];

  /** 「改金額或週期」：舊的結束、新的開始 */
  function changer(f) {
    const now = h('input', {type: 'text', readonly: true});
    now.value = money(f.amount);
    let next = null, from = thisMonth, cycle = f.cycleMonths;
    const line = h('p', {class: 'msg bad', role: 'alert'});
    const nextBox = h('input', {type: 'text', inputmode: 'decimal', autocomplete: 'off'});
    nextBox.addEventListener('input', () => { next = nextBox.value.trim() ? parseFigure(nextBox.value) : null; });
    const fromBox = h('input', {type: 'month', placeholder: 'YYYY-MM', min: '2000-01', max: '2099-12'});
    fromBox.value = from;
    fromBox.addEventListener('input', () => { from = fromBox.value.trim(); });
    const panel = h('div', {class: 'change', hidden: true},
      grid(field('新的金額', nextBox),
        select('新的週期', cycle, cycleOptions(f), v => { cycle = Number(v); }),
        field('從哪個月起', fromBox)),
      editable(h('button', {type: 'button', class: 'btn', onclick: () => {
        if (next === null) return void (line.textContent = '請填新的金額');
        if (!isMonth(from)) return void (line.textContent = '月份格式像 2026-01');
        if (f.endMonth && f.endMonth < from) return void (line.textContent = '這項在那個月之前就結束了');
        finance.fixed = changeFixed(finance.fixed, f.id, next, from, cycle);
        commit('fixed');
        saver.flush();
        renderFixed();
        toast('改好了，之前的月份不變');
      }}, '確定修改')),
      line);
    return h('div', {class: 'stack'},
      field('每期金額', now),
      !(f.endMonth && f.endMonth < thisMonth) && [ // 已結束的不用再改
        editable(h('button', {type: 'button', class: 'btn ghost', onclick: () => { panel.hidden = !panel.hidden; }}, '改金額或週期')),
        panel]);
  }

  function addFixed(name = '', cycleMonths = 1, category = '🏠 生活', type = '必要', method = '') {
    const item = {id: crypto.randomUUID(), name, cycleMonths, amount: 0, category, type,
      startMonth: thisMonth, endMonth: null, method, chargeNote: '', dueNote: ''};
    fresh.add(item.id);
    finance.fixed = [...finance.fixed, item];
    commit('fixed');
    renderFixed(item.id);
    const card = fixedList.lastElementChild;
    card.querySelectorAll('input')[name ? 1 : 0].focus();
    card.scrollIntoView({block: 'nearest'});
    toast('固定支出會自動算入，不用再記一次');
  }

  const chip = (label, onclick) => editable(h('button', {type: 'button', class: 'chip', onclick}, label));
  renderFixed();
  const fixedSection = section('固定支出', false,
    h('p', {class: 'note'}, ...phrases('固定支出會自動算入', '有記帳的月份，', '不用再記一次')),
    sumLine('本月平均', () => money(monthlyFixed())),
    sumLine('一年合計', () => money(monthlyFixed() * 12)),
    fixedList,
    !readOnly && h('p', {class: 'field-label'}, '點一下新增'),
    !readOnly && h('div', {class: 'chips'},
      COMMON.map(common => chip(common[0], () => addFixed(...common))),
      chip('＋ 自己新增', () => addFixed())));

  // ----- 月預算 -----

  const budgetSection = section('月預算', false,
    grid(EXPENSE_CATEGORIES.map(c => figure(c, finance.budgets[c] || 0, n => {
      finance.budgets[c] = n;
      commit('budgets');
    }))),
    sumLine('預算合計', () => money(EXPENSE_CATEGORIES.reduce((total, c) => total + (finance.budgets[c] || 0), 0))));

  // ----- 資產、負債、存款 -----

  function balanceSheet(when) {
    const assets = finance.assets[when] ??= emptyFinance().assets[when];
    const total = list => list.reduce((sum, x) => sum + (x || 0), 0);

    const assetBox = [
      h('h3', null, '資產'),
      grid(ASSETS.map(([key, label, liquid]) => figure(`${label}・${liquid ? '流動' : '非流動'}`, assets[key] || 0, n => {
        assets[key] = n;
        commit('assets');
      }))),
      sumLine('資產總計', () => money(total(Object.values(finance.assets[when])))),
    ];

    const debtItem = kind => {
      let debt = finance.liabilities[when].find(d => d.kind === kind);
      const set = (key, value) => {
        if (!debt) {
          debt = emptyDebt(kind);
          finance.liabilities[when].push(debt);
        }
        debt[key] = value;
        if (debt.monthly || debt.remaining) {
          finance.liabilities[when] = finance.liabilities[when].filter(d => d.kind !== QUICK_DEBT);
        }
        commit('liabilities');
      };
      return h('details', {class: 'item'},
        h('summary', null, h('span', {class: 'item-name'}, kind),
          live(h('small'), () => debt?.remaining ? `剩 ${money(debt.remaining)}` : '')),
        h('div', {class: 'stack'},
          grid(DEBT_FIELDS.map(([key, label]) => figure(label, debt?.[key] || 0, n => set(key, n)))),
          text('備註', debt?.note, v => set('note', v))));
    };

    const cashItem = currency => {
      const found = () => finance.savings[when].find(c => c.currency === currency);
      const set = (key, value) => {
        let cash = found();
        if (!cash) {
          cash = {currency, amount: 0, rate: RATES[currency]};
          finance.savings[when].push(cash);
        }
        cash[key] = value;
        commit('savings');
      };
      const rate = figure('匯率', found()?.rate ?? RATES[currency], n => set('rate', n), {positive: true});
      if (currency === '台幣') lock(rate.querySelector('input'), true);
      const amountBox = () => {
        const box = figure(`${currency}數額`, found()?.amount || 0, n => set('amount', n));
        if (currency === '台幣') mirror(box.querySelector('input'), () => found()?.amount || 0);
        return box;
      };
      return h('div', {class: 'cash'},
        grid(amountBox(), rate),
        currency !== '台幣' && live(h('p', {class: 'note num'}), () => `換算台幣 ${money((found()?.amount || 0) * (found()?.rate || 0))}`));
    };

    return h('div', {class: 'stack', hidden: when !== 'start'},
      assetBox,
      h('h3', null, '負債'),
      DEBTS.map(debtItem),
      sumLine('剩餘總額', () => money(total(finance.liabilities[when].map(d => d.remaining)))),
      sumLine('每月應繳', () => money(total(finance.liabilities[when].map(d => d.monthly)))),
      h('h3', null, '存款'),
      Object.keys(RATES).map(cashItem),
      sumLine('存款換算台幣', () => money(total(finance.savings[when].map(c => c.amount * c.rate)))));
  }

  const panels = {start: balanceSheet('start'), end: balanceSheet('end')};
  const whenButtons = [['start', '年初'], ['end', '年末']].map(([when, label]) =>
    h('button', {type: 'button', 'aria-pressed': String(when === 'start'), onclick: event => {
      for (const button of whenButtons) button.setAttribute('aria-pressed', String(button === event.currentTarget));
      for (const key in panels) panels[key].hidden = key !== when;
    }}, label));
  const worthSection = section('資產、負債、存款', false,
    sumLine('淨資產（年初）', () => money(netWorth(finance).start)),
    sumLine('淨資產（年末）', () => money(netWorth(finance).end)),
    sumLine('淨資產成長', () => percent(netWorth(finance).growth)),
    h('div', {class: 'segment', role: 'group', 'aria-label': '年初或年末'}, whenButtons),
    panels.start, panels.end);

  // ----- 目標基金 -----

  const goalCard = ([name, icon]) => {
    let goal = finance.goals.find(g => g.name === name);
    const set = (key, value) => {
      if (!goal) {
        goal = {name, target: 0, saved: 0, monthly: 0};
        finance.goals.push(goal);
      }
      goal[key] = value;
      commit('goals');
    };
    return h('div', {class: 'goal'},
      h('h3', null, `${icon} ${name}`),
      grid([['target', '目標金額'], ['saved', '已累積'], ['monthly', '每月提撥']].map(([key, label]) =>
        figure(label, goal?.[key] || 0, n => set(key, n)))),
      live(h('p', {class: 'note'}), () => {
        const {rate, monthsLeft} = goalStats(goal ?? {target: 0, saved: 0, monthly: 0});
        if (rate === null) return '填目標金額就會算達成率';
        const left = rate >= 1 ? '已達成' : monthsLeft === null ? '填每月提撥算還需幾個月' : `還需 ${monthsLeft} 個月`;
        return `達成率 ${percent(rate)}・${left}`;
      }));
  };
  const goalTotal = key => finance.goals.reduce((total, g) => total + (g[key] || 0), 0);
  const goalSection = section('目標基金', false,
    GOALS.map(goalCard),
    sumLine('目標合計', () => money(goalTotal('target'))),
    sumLine('已累積合計', () => money(goalTotal('saved'))),
    sumLine('每月提撥合計', () => money(goalTotal('monthly'))));

  // ----- 指標與年度統計（跟著年份） -----

  const yearMessages = []; // 每個年份切換列下面各一個（圖表視窗裡也有）
  const yearError = text => yearMessages.forEach(line => { line.textContent = text; });
  let wanted = year;
  async function pickYear(y) {
    wanted = y;
    yearError('');
    try {
      const loaded = await loadMonths(y);
      if (wanted !== y) return;
      year = y;
      entries = loaded;
      refresh();
    } catch (error) {
      if (wanted === y) yearError(error.message);
    }
  }
  const yearNav = () => {
    const arrow = (delta, label, name) => h('button', {type: 'button', class: 'icon-btn', 'aria-label': name,
      onclick: () => pickYear(wanted + delta)}, label);
    const title = live(h('strong', {'aria-live': 'polite'}), () => `${year} 年`);
    const line = h('p', {class: 'msg bad', role: 'alert'});
    yearMessages.push(line);
    return h('div', null,
      h('div', {class: 'month-nav'}, arrow(-1, '‹', '前一年'), title, arrow(1, '›', '後一年')), line);
  };

  const indicatorList = h('ul', {class: 'cat-list'});
  const tableBox = h('div', {class: 'table-box', tabindex: '0', role: 'region', 'aria-label': '年度統計表'});
  outputs.push(() => {
    const summary = yearSummary(entries, finance, year);
    indicatorList.replaceChildren(...indicatorRows(summary, finance).map(row => h('li', null,
      h('span', null, row.label),
      h('strong', {class: 'num'}, row.text),
      h('span', {class: 'note how'}, row.how),
      h('small', null, `健康 ${row.ref}`))));
    const scrolled = tableBox.scrollLeft;
    tableBox.replaceChildren(yearTable(summary));
    tableBox.scrollLeft = scrolled;
  });

  const indicatorSection = section('7 項指標', true,
    yearNav(), indicatorList,
    h('p', {class: 'note'}, ...phrases('資產、負債、存款', '用的是年末的數字')));
  const tableSection = section('年度統計', false,
    yearNav(),
    h('p', {class: 'note'}, '表格可以左右滑'),
    tableBox);

  // ----- 圖表（打開時才畫） -----

  const charts = createCharts(() => {
    const summary = yearSummary(entries, finance, year);
    return {year, summary, finance, raw: indicators(summary, finance), rows: indicatorRows(summary, finance),
      assetLabels: ASSETS, goalNames: GOALS};
  }, yearNav());
  outputs.push(charts.redraw);

  // ----- 快速健檢 -----

  const quickBox = (label, key, locked, set) => {
    const box = figure(label, quickValues(finance)[key], set);
    const input = box.querySelector('input');
    const hint = h('small', {class: 'note'});
    box.append(hint);
    mirror(input, () => quickValues(finance)[key]);
    const update = () => {
      const off = quickValues(finance)[locked];
      lock(input, off);
      hint.textContent = off ? '已用下面詳細資料算出' : '';
    };
    outputs.push(update);
    update();
    return box;
  };
  const quickSection = h('section', {class: 'card stack'},
    h('h2', null, '快速健檢'),
    h('p', {class: 'note'}, ...phrases('填這 2 格就好，', '其他用你記的帳算')),
    quickBox('① 存款＋可隨時賣的投資', 'liquid', 'liquidFromDetail', n => {
      setQuickLiquid(finance, n);
      commit('savings');
    }),
    quickBox('② 每月貸款還款合計', 'debt', 'debtFromDetail', n => {
      setQuickDebt(finance, n);
      commit('liabilities');
    }));

  // ----- 存檔狀態 -----

  const state = h('p', {class: 'save-state', role: 'status'});
  let hideTimer;
  if (saver) {
    saver.onState = (name, error) => {
      clearTimeout(hideTimer);
      state.classList.toggle('bad', name === 'error');
      if (name === 'saving') state.textContent = '儲存中…';
      if (name === 'saved') {
        state.textContent = '已儲存';
        hideTimer = setTimeout(() => { state.textContent = ''; }, 2000);
      }
      if (name === 'error') {
        if (!state.isConnected) return toast(`健檢還沒存到：${error.message}`);
        state.replaceChildren(`還沒存到：${error.message}`,
          h('button', {type: 'button', class: 'link', onclick: () => saver.flush()}, '再試一次'));
      }
    };
  }

  el.replaceChildren(h('h1', null, '財務健檢'),
    h('div', {class: 'stack health'},
      !readOnly && offlineNote(),
      quickSection, indicatorSection, charts.button,
      h('h2', null, '想看更完整（選填）'),
      fixedSection, budgetSection, worthSection, goalSection, tableSection, state,
      charts.dialog));
  refresh();
  // 上次沒存成功的，打開時直接顯示
  if (saver && Object.keys(saver.pending()).length) saver.flush();
}

function yearTable({months: list, total}) {
  const row = (label, pick, strong) => h('tr', {class: strong ? 'strong' : null},
    h('th', {scope: 'row'}, label),
    [...list, total].map(m => h('td', null, money(pick(m)))));
  const head = h('tr', null, h('th', {scope: 'col'}, '類別'),
    [...list.map((_, i) => `${i + 1} 月`), '合計'].map(name => h('th', {scope: 'col'}, name)));
  return h('table', null,
    h('thead', null, head),
    h('tbody', null,
      EXPENSE_CATEGORIES.map(c => row(c, m => m.byCategory[c])),
      row('支出總計', m => m.expenseTotal, true),
      row('儲蓄投資', m => m.saving),
      row('必要支出', m => m.need),
      row('想要支出', m => m.want),
      INCOME_CATEGORIES.map(c => row(c, m => m.incomeByCategory[c])),
      row('收入總計', m => m.incomeTotal, true),
      row('結餘', m => m.balance, true)));
}

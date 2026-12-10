// 記帳計算核心：公式照原始 Numbers 記帳表（比值一律是小數，分母 0 回 null）

export const SAVING_CATEGORY = '📈 儲蓄投資';
/** 支出 8 類（不含儲蓄投資） */
export const EXPENSE_CATEGORIES = ['🍔 餐食','🏠 生活','🛍️ 消費','🏦 貸款','🧾 稅賦','🧧 孝親','☂️ 保險','📦 其他'];
export const INCOME_CATEGORIES = ['💰 主動收入','💲 被動收入','💵 額外獎金','💴 其他'];
export const TYPES = ['必要','想要','儲蓄'];

const emptyAsset = () => ({realEstate:0, fund:0, stock:0, policy:0, car:0, metal:0});

export const emptyFinance = () => ({
  fixed: [],
  budgets: {},
  assets: {start: emptyAsset(), end: emptyAsset()},
  liabilities: {start: [], end: []},
  savings: {start: [], end: []},
  goals: [],
});

/** 使用者輸入的金額字串 → 數字；不合格回 null。接受全形數字與千分位逗號。 */
export function parseAmount(s) {
  const text = String(s).normalize('NFKC').replaceAll(',', '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && n < 1e8 ? n : null;
}

const sum = (list, pick) => list.reduce((total, item) => total + (Number(pick(item)) || 0), 0);
const zeros = keys => Object.fromEntries(keys.map(k => [k, 0]));
const ratio = (a, b) => b ? a / b : null;

export function monthSummary(entries, finance, ym) {
  const mine = entries.filter(x => x.date.startsWith(ym + '-'));
  const hasRecord = mine.some(x => x.amount > 0);

  // 固定支出只在「有記帳」且落在起訖內的月份計入，金額按週期平均到每月
  const fixed = !hasRecord ? [] : finance.fixed
    .filter(f => f.startMonth <= ym && (!f.endMonth || ym <= f.endMonth))
    .map(f => ({category: f.category, type: f.type, amount: f.cycleMonths ? f.amount / f.cycleMonths : 0}));
  const spent = [...mine.filter(x => x.kind === 'expense'), ...fixed];
  const income = mine.filter(x => x.kind === 'income');

  const totalOf = (list, key, value) => sum(list.filter(x => x[key] === value), x => x.amount);
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c, totalOf(spent, 'category', c)]));
  const incomeByCategory = Object.fromEntries(INCOME_CATEGORIES.map(c => [c, totalOf(income, 'category', c)]));
  const expenseTotal = sum(Object.values(byCategory), v => v);
  const saving = totalOf(spent, 'category', SAVING_CATEGORY);
  const incomeTotal = sum(Object.values(incomeByCategory), v => v);

  return {
    byCategory,
    incomeByCategory,
    expenseTotal,
    saving,
    need: totalOf(spent, 'type', '必要'),
    want: totalOf(spent, 'type', '想要'),
    incomeTotal,
    balance: incomeTotal - expenseTotal - saving,
    hasRecord,
    remaining: Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c, (finance.budgets[c] || 0) - byCategory[c]])),
  };
}

/** months：{'YYYY-MM': Entry[]}；total 是 12 個月的金額加總（沒有 hasRecord、remaining） */
export function yearSummary(months, finance, year) {
  const list = Array.from({length: 12}, (_, i) => {
    const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
    return monthSummary(months[ym] || [], finance, ym);
  });
  const total = zeros(['expenseTotal','saving','need','want','incomeTotal','balance']);
  for (const key of Object.keys(total)) total[key] = sum(list, m => m[key]);
  total.byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map(c => [c, sum(list, m => m.byCategory[c])]));
  total.incomeByCategory = Object.fromEntries(INCOME_CATEGORIES.map(c => [c, sum(list, m => m.incomeByCategory[c])]));
  return {months: list, total};
}

const cashTotal = list => sum(list, c => c.amount * c.rate);

/** year：yearSummary 的結果 */
export function indicators(year, finance) {
  const t = year.total;
  const monthsWith = key => Math.max(1, year.months.filter(m => m[key] > 0).length);
  const liquid = finance.assets.end.fund + finance.assets.end.stock + cashTotal(finance.savings.end);
  return {
    savingRate: ratio(t.saving, t.incomeTotal),
    needRatio: ratio(t.need, t.incomeTotal),
    wantRatio: ratio(t.want, t.incomeTotal),
    insTaxRatio: ratio(t.byCategory['🧾 稅賦'] + t.byCategory['☂️ 保險'], t.incomeTotal),
    freedom: ratio(t.incomeByCategory['💲 被動收入'], t.expenseTotal),
    emergencyMonths: ratio(liquid, t.expenseTotal / monthsWith('expenseTotal')),
    debtRatio: ratio(sum(finance.liabilities.end, d => d.monthly), t.incomeTotal / monthsWith('incomeTotal')),
  };
}

export function netWorth(finance) {
  const at = key => sum(Object.values(finance.assets[key]), v => v)
    + cashTotal(finance.savings[key])
    - sum(finance.liabilities[key], d => d.remaining);
  const start = at('start'), end = at('end');
  return {start, end, growth: ratio(end - start, Math.abs(start))};
}

export function goalStats({target, saved, monthly}) {
  return {
    rate: ratio(saved, target),
    monthsLeft: target && monthly ? Math.ceil(Math.max(0, target - saved) / monthly) : null,
  };
}

/** 固定支出改金額（可一起改週期）：舊的結束在 ym 前一個月、新的從 ym 開始，過去月份不跟著變。回傳新陣列 */
export function changeFixed(list, id, newAmount, ym, cycleMonths) {
  const [y, m] = ym.split('-').map(Number);
  const before = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return list.flatMap(f => {
    if (f.id !== id || (f.endMonth && f.endMonth < ym)) return [f];
    const next = {...f, amount: newAmount, cycleMonths: cycleMonths ?? f.cycleMonths};
    if (f.startMonth >= ym) return [next];
    return [{...f, endMonth: before}, {...next, id: crypto.randomUUID(), startMonth: ym}];
  });
}

/** 有沒有任何一位已開通的客戶，記帳跨了兩個不同月份（後台提醒用）。讀不到的人跳過 */
export async function anyoneCrossedMonth(store, members) {
  for (const m of members) {
    if (m.status !== 'approved' || m.isAdmin) continue;
    try {
      const months = await store.listMonths(m.uid);
      if (Object.values(months).filter(list => list?.length).length >= 2) return true;
    } catch (error) { console.warn(error); }
  }
  return false;
}

// 記一筆：存檔邏輯（可在 node 測）＋表單畫面。「本月」修改紀錄也用同一個表單。
import {parseAmount, EXPENSE_CATEGORIES, INCOME_CATEGORIES, SAVING_CATEGORY, TYPES} from './calc.js';
import {taipeiDate, award, cityState} from './city.js';
import {celebrate, celebrationKind} from './city-view.js';
import {h, phrases, needsOnline, setOff, offlineNote} from './dom.js';

const WANT_BY_DEFAULT = ['🛍️ 消費', '📦 其他'];
const METHODS = ['現金', '信用卡', '轉帳', '行動支付', '其他'];

export const defaultType = category => category === SAVING_CATEGORY ? '儲蓄'
  : WANT_BY_DEFAULT.includes(category) ? '想要' : '必要';

const categoriesOf = kind => kind === 'income' ? INCOME_CATEGORIES : [...EXPENSE_CATEGORIES, SAVING_CATEGORY];

const isDate = text => /^20\d\d-\d\d-\d\d$/.test(text)
  && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text);

// ---------- 存檔 ----------

/** 今天（台北）還沒拿過建材就拿 1 個 */
async function giveMaterial(store, uid, now) {
  const today = taipeiDate(now);
  const {awarded} = award(await store.getMaterialDays(uid), today);
  if (awarded) await store.addMaterialDay(uid, today);
  return awarded;
}

async function write(store, uid, draft, now) {
  const {id, oldDate, date, category} = draft;
  const kind = draft.kind === 'income' ? 'income' : 'expense';
  const amount = parseAmount(draft.amount);
  if (!id) throw new Error('紀錄缺少編號');
  if (amount === null) throw new Error('金額請填大於 0 的數字');
  if (!categoriesOf(kind).includes(category)) throw new Error('請選一個類別');
  if (!isDate(date)) throw new Error('日期不對');

  const month = date.slice(0, 7);
  const moved = oldDate && oldDate.slice(0, 7) !== month;
  const existing = (await store.getMonth(uid, (oldDate || date).slice(0, 7))).find(x => x.id === id);
  const type = kind === 'income' ? ''
    : category !== SAVING_CATEGORY && TYPES.includes(draft.type) ? draft.type : defaultType(category);
  const entry = {id, kind, date, amount, category, type,
    note: String(draft.note ?? '').trim(), method: draft.method || '',
    createdAt: existing?.createdAt ?? now};

  // putEntry 以 entry.date 決定月份；換月份用 moveEntry，刪舊寫新一起成功或一起失敗
  if (moved) await store.moveEntry(uid, oldDate, entry);
  else await store.putEntry(uid, entry);

  // 修改舊帳不算「今天記帳」：不給建材、不計次
  if (oldDate) return {entry, awarded: false};
  // 帳已經寫進去了，後面失敗也算存好；否則使用者重送、改了日期就會多一筆
  const awarded = await giveMaterial(store, uid, now).catch(error => { console.warn(error); return false; });
  if (!existing) await store.touchUsage(uid, {entry: true}).catch(error => console.warn(error));
  return {entry, awarded};
}

const pending = new Map();

/**
 * draft：{id, kind, amount, date, category, type?, note?, method?, oldDate?}
 * id 在表單打開時產生，重送只會蓋掉同一筆。oldDate 有值＝修改舊紀錄。
 */
export function saveRecord(store, uid, draft, now = Date.now()) {
  const key = `${uid}:${draft.id}`;
  const running = pending.get(key);
  if (running) return running.then(result => ({...result, awarded: false}));
  const task = write(store, uid, draft, now).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

export async function zeroSpend(store, uid, now = Date.now()) {
  return {awarded: await giveMaterial(store, uid, now)};
}

// ---------- 畫面 ----------

/** 畫面下方浮出的短訊息 */
export function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = h('p', {class: 'toast', role: 'status'}, ...phrases(...text.split(/(?<=[，！])/)));
  document.body.append(el);
  setTimeout(() => el.remove(), 3000);
}

/** 有拿到建材就蓋章慶祝，沒有就只顯示短訊息 */
async function reward(store, uid, awarded, otherwise) {
  if (!awarded) return toast(otherwise);
  try {
    const state = cityState((await store.getMaterialDays(uid)).length);
    celebrate(celebrationKind(state), state);
  } catch (error) {
    console.warn(error);
    toast('寶寶蓋章！拿到 1 個建材');
  }
}

/** 分類字串 '🍔 餐食' → ['🍔', '餐食'] */
export const splitCategory = category => category.split(' ');

/** 一排單選按鈕；回傳 {el, set(value)} */
function choices(className, label, onPick) {
  const el = h('div', {class: className, role: 'group', 'aria-label': label});
  const set = value => {
    for (const button of el.children) button.setAttribute('aria-pressed', String(button.dataset.value === value));
  };
  const fill = (options, render) => el.replaceChildren(...options.map(value =>
    h('button', {type: 'button', 'data-value': value, 'aria-pressed': 'false',
      onclick: () => { set(value); onPick(value); }}, render(value))));
  return {el, set, fill};
}

/** entry 有值＝修改。onSaved(結果) 在存檔成功後呼叫 */
export function entryForm({store, uid, entry, onSaved}) {
  const draft = entry
    ? {...entry, oldDate: entry.date}
    : {id: crypto.randomUUID(), kind: 'expense', date: taipeiDate(Date.now()), category: '', type: '', method: ''};
  let dateTouched = Boolean(entry);
  let typeTouched = false; // 自己點過類型就不再用類別預設蓋掉

  const amount = h('input', {id: 'amount', class: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0'});
  const date = h('input', {id: 'date', type: 'date', min: '2000-01-01', max: '2099-12-31'});
  const note = h('input', {id: 'note', maxlength: '100', autocomplete: 'off'});
  const method = h('select', {id: 'method'}, h('option', {value: ''}, '不填'),
    [...new Set([...METHODS, draft.method].filter(Boolean))].map(m => h('option', {value: m}, m)));
  amount.value = entry ? String(entry.amount) : '';
  date.value = draft.date;
  note.value = draft.note ?? '';
  method.value = draft.method;
  date.addEventListener('input', () => { dateTouched = true; });

  const kinds = choices('segment', '支出或收入', value => {
    if (value === draft.kind) return;
    Object.assign(draft, {kind: value, category: '', type: ''});
    typeTouched = false;
    paint();
  });
  kinds.fill(['expense', 'income'], v => v === 'income' ? '收入' : '支出');

  const types = choices('segment', '類型', value => { draft.type = value; typeTouched = true; });
  types.fill(TYPES, v => v);
  const typeField = h('div', {class: 'field'}, h('span', {class: 'field-label'}, '類型'), types.el);

  const categories = choices('categories', '類別', value => {
    if (value === draft.category) return;
    draft.category = value;
    if (!typeTouched) draft.type = ''; // 空的＝跟著類別預設
    paintType();
  });
  const hint = h('p', {class: 'note'}, ...phrases('固定支出會自動算入，', '不用再記一次'));

  function paintType() {
    const saving = draft.category === SAVING_CATEGORY;
    types.set(saving ? '儲蓄' : draft.type || (draft.category && defaultType(draft.category)));
    for (const button of types.el.children) button.disabled = saving && button.dataset.value !== '儲蓄';
  }
  function paint() {
    kinds.set(draft.kind);
    categories.el.dataset.kind = draft.kind;
    categories.fill(categoriesOf(draft.kind), value => {
      const [icon, name] = splitCategory(value);
      return [h('span', {class: 'cat-icon', 'aria-hidden': 'true'}, icon), h('span', null, name)];
    });
    categories.set(draft.category);
    typeField.hidden = hint.hidden = draft.kind === 'income';
    paintType();
  }
  paint();

  // 沒網路：一打開就看到提醒、送出鈕停用（已打的字留著，網路回來就能送）
  const submit = needsOnline(h('button', {class: 'btn'}, entry ? '儲存修改' : '記下去'));
  const line = h('p', {class: 'msg bad', role: 'alert'});

  return h('form', {class: 'card', novalidate: true, onsubmit: async event => {
    event.preventDefault();
    if (submit.disabled) return;
    setOff(submit, true);
    line.textContent = '';
    try {
      // 表單放過午夜也要記在「今天」
      if (!dateTouched) date.value = taipeiDate(Date.now());
      const result = await saveRecord(store, uid,
        {...draft, amount: amount.value, date: date.value, note: note.value, method: method.value});
      onSaved(result);
    } catch (error) {
      line.textContent = error.message;
      setOff(submit, false);
    }
  }},
    offlineNote(),
    kinds.el,
    h('label', {for: 'amount'}, '金額'), amount,
    categories.el,
    h('label', {for: 'date'}, '日期'), date,
    h('div', {class: 'more'},
      h('p', {class: 'more-title'}, '備註、類型、付款方式（選填）'),
      h('div', {class: 'field'}, h('label', {for: 'note'}, '備註'), note),
      typeField,
      h('div', {class: 'field'}, h('label', {for: 'method'}, '付款方式'), method)),
    submit, line, hint);
}

export function renderRecord(el, {store, member}) {
  const {uid} = member;
  const zero = needsOnline(h('button', {type: 'button', class: 'btn ghost', onclick: async () => {
    setOff(zero, true);
    try {
      const {awarded} = await zeroSpend(store, uid);
      await reward(store, uid, awarded, '今天的建材已經拿過了');
    } catch (error) { toast(error.message); }
    setOff(zero, false);
  }}, '今天零花費'));

  // 存完換一張新表單（新的 id），支出／收入停在剛剛那一邊
  const blank = kind => {
    const form = entryForm({store, uid, onSaved: ({entry, awarded}) => {
      reward(store, uid, awarded, '記好了');
      if (!form.isConnected) return;
      const next = blank(entry.kind);
      form.replaceWith(next);
    }});
    if (kind === 'income') form.querySelector('[data-value="income"]').click();
    return form;
  };

  el.replaceChildren(h('h1', null, '記一筆'), blank(), zero);
}

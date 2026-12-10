// 記一筆：存檔邏輯（可在 node 測）＋表單畫面。「本月」修改紀錄也用同一個表單。
import {parseAmount, EXPENSE_CATEGORIES, INCOME_CATEGORIES, SAVING_CATEGORY, TYPES} from './calc.js';
import {taipeiDate, award, cityState} from './city.js';
import {celebrate, celebrationKind} from './city-view.js';
import {h, phrases, needsOnline, setOff, offlineNote} from './dom.js';
import {money} from './format.js';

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

// ---------- 按天的清單（本月、記一筆共用） ----------

/** 同一天的放一起：新的日期在上面，同一天後記的在上面 */
export function groupByDay(entries) {
  const days = new Map();
  for (const entry of [...entries].reverse()) {
    if (!days.has(entry.date)) days.set(entry.date, {date: entry.date, income: 0, expense: 0, saving: 0, entries: []});
    const day = days.get(entry.date);
    const key = entry.kind === 'income' ? 'income' : entry.category === SAVING_CATEGORY ? 'saving' : 'expense';
    day[key] += entry.amount;
    day.entries.push(entry);
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

const dayName = date => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}（${'日一二三四五六'[new Date(date).getUTCDay()]}）`;

/** 一天一段：日期＋小計，下面是那天的每一筆（點了呼叫 onEdit） */
export function dayList(entries, onEdit) {
  const row = entry => {
    const [icon, name] = splitCategory(entry.category);
    return h('li', null, h('button', {type: 'button', class: 'entry', onclick: () => onEdit(entry)},
      h('span', {class: 'cat-icon', 'aria-hidden': 'true'}, icon),
      h('span', {class: 'entry-text'},
        h('span', null, name),
        entry.note && h('small', null, entry.note)),
      h('span', {class: entry.kind === 'income' ? 'num in' : 'num'},
        `${entry.kind === 'income' ? '+' : ''}${money(entry.amount)}`)));
  };
  return groupByDay(entries).map(day => h('div', {class: 'day'},
    h('h3', {class: 'day-head'},
      h('span', null, dayName(day.date)),
      h('small', null, [
        day.expense && `支出 ${money(day.expense)}`,
        day.income && `收入 ${money(day.income)}`,
        day.saving && `儲蓄 ${money(day.saving)}`].filter(Boolean).join('・'))),
    h('ul', {class: 'entries'}, day.entries.map(row))));
}

/** 修改一筆的整頁：改、刪、返回。done() 回到原本的清單 */
export function editView(el, {store, uid, entry, done, backLabel, onMoved = () => '改好了'}) {
  const form = entryForm({store, uid, entry, onSaved: ({entry: saved}) => {
    toast(onMoved(saved));
    if (form.isConnected) done();
  }});

  // 刪除要按兩次
  let armed = false;
  const remove = needsOnline(h('button', {type: 'button', class: 'btn danger', onclick: async () => {
    if (!armed) {
      armed = true;
      remove.textContent = '再按一次，確定刪除';
      return;
    }
    setOff(remove, true);
    try {
      await store.deleteEntry(uid, entry.date, entry.id);
      toast('刪掉了');
      if (form.isConnected) done();
    } catch (error) {
      toast(error.message);
      setOff(remove, false);
    }
  }}, '刪除這筆'));

  el.replaceChildren(h('h1', null, '修改紀錄'), form, remove,
    h('button', {type: 'button', class: 'link', onclick: done}, backLabel));
  window.scrollTo(0, 0);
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
      showToday();
      if (!form.isConnected) return;
      const next = blank(entry.kind);
      form.replaceWith(next);
    }});
    if (kind === 'income') form.querySelector('[data-value="income"]').click();
    return form;
  };

  // 今天記的：打錯可以馬上點來改
  const today = h('div');
  let latest = 0;
  async function showToday() {
    const ticket = ++latest;
    const date = taipeiDate(Date.now());
    try {
      const entries = (await store.getMonth(uid, date.slice(0, 7))).filter(x => x.date === date);
      if (ticket !== latest) return;
      today.replaceChildren(...entries.length ? [h('section', {class: 'card'},
        h('h2', null, '今天記的'),
        h('p', {class: 'note'}, ...phrases('點一筆可以', '修改或刪除')),
        dayList(entries, entry => editView(el, {store, uid, entry, backLabel: '不改了，回記一筆',
          done: () => renderRecord(el, {store, member})})))] : []);
    } catch (error) { console.warn(error); }
  }

  el.replaceChildren(h('h1', null, '記一筆'), blank(), zero, today);
  showToday();
}

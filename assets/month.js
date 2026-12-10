// 本月：切月份、四個總數、8 類花費與預算剩餘、明細（點一筆可改可刪）。
import {monthSummary, EXPENSE_CATEGORIES} from './calc.js';
import {taipeiDate} from './city.js';
import {h, phrases} from './dom.js';
import {money} from './format.js';
import {dayList, editView} from './record.js';

export function shiftMonth(ym, delta) {
  const [year, month] = ym.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}

const monthName = ym => `${ym.slice(0, 4)} 年 ${Number(ym.slice(5))} 月`;

export function renderMonth(el, {store, member}) {
  const {uid} = member;
  let ym = taipeiDate(Date.now()).slice(0, 7);
  let latest = 0; // 快速切月份時，只畫最後一次

  async function list() {
    const ticket = ++latest;
    const title = h('h2', {class: 'month-name', 'aria-live': 'polite'}, monthName(ym));
    const arrow = (delta, text, label) => h('button', {type: 'button', class: 'icon-btn', 'aria-label': label,
      onclick: () => { ym = shiftMonth(ym, delta); list(); }}, text);
    const body = h('div', {class: 'stack'}, h('p', {class: 'note'}, '讀取中…'));
    el.replaceChildren(h('h1', null, '本月'),
      h('div', {class: 'month-nav'}, arrow(-1, '‹', '上個月'), title, arrow(1, '›', '下個月')),
      body);
    try {
      const [entries, finance] = await Promise.all([store.getMonth(uid, ym), store.getFinance(uid)]);
      if (ticket === latest) body.replaceChildren(...content(entries, finance));
    } catch (error) {
      if (ticket === latest) body.replaceChildren(h('p', {class: 'msg bad'}, error.message));
    }
  }

  function content(entries, finance) {
    const s = monthSummary(entries, finance, ym);
    const total = (label, value) => h('div', {class: 'total'},
      h('span', {class: 'field-label'}, label), h('strong', null, money(value)));

    const category = name => {
      const budget = finance.budgets[name] || 0;
      const left = s.remaining[name];
      return h('li', null,
        h('span', null, name),
        h('span', {class: 'num'}, money(s.byCategory[name])),
        h('small', {class: budget && left < 0 ? 'over' : null},
          !budget ? '未設預算' : left < 0 ? `超支 ${money(-left)}` : `預算剩 ${money(left)}`));
    };

    return [
      h('div', {class: 'totals'},
        total('收入', s.incomeTotal), total('支出', s.expenseTotal),
        total('儲蓄投資', s.saving), total('結餘', s.balance)),
      h('section', {class: 'card'},
        h('h2', null, '支出類別'),
        h('ul', {class: 'cat-list'}, EXPENSE_CATEGORIES.map(category)),
        finance.offline && h('p', {class: 'note'}, ...phrases('離線中：', '固定支出和預算', '連上網路後才會算進來')),
        s.hasRecord && finance.fixed.some(f => f.startMonth <= ym && (!f.endMonth || ym <= f.endMonth)) && h('p', {class: 'note'}, '金額已含固定支出')),
      h('section', {class: 'card'},
        h('h2', null, '明細'),
        entries.length
          ? [h('p', {class: 'note'}, ...phrases('點一筆可以', '修改或刪除')),
            ...dayList(entries, edit)]
          : h('p', {class: 'note'}, '這個月還沒有紀錄')),
    ];
  }

  function edit(entry) {
    latest++;
    editView(el, {store, uid, entry, done: list, backLabel: '不改了，回明細', onMoved: saved => {
      const to = saved.date.slice(0, 7);
      return to === ym ? '改好了' : `改好了，移到 ${monthName(to)}`;
    }});
  }

  list();
}

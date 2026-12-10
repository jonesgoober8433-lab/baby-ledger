import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAmount, emptyFinance, monthSummary, yearSummary, indicators, netWorth, goalStats,
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, TYPES, SAVING_CATEGORY, changeFixed} from '../assets/calc.js';
import {money, csvCell} from '../assets/format.js';

// emptyFinance() 要先展開，否則會把下面的 fixed、budgets 蓋成空的
const F = {...emptyFinance(), fixed:[{id:'f',name:'房租',cycleMonths:1,amount:12000,category:'🏠 生活',type:'必要',startMonth:'2026-03',endMonth:'2026-06'}],budgets:{'🍔 餐食':5000}};
const e = (date,amount,category,type,kind='expense') => ({id:date+amount,kind,date,amount,category,type,note:'',method:'',createdAt:0});
const fx = (amount,category,type,extra={}) => ({id:category,name:'x',cycleMonths:1,amount,category,type,startMonth:'2026-01',endMonth:null,method:'',chargeNote:'',dueNote:'',...extra});

test('常數', () => {
  assert.equal(EXPENSE_CATEGORIES.length, 8);
  assert.equal(SAVING_CATEGORY, '📈 儲蓄投資');
  assert.ok(!EXPENSE_CATEGORIES.includes(SAVING_CATEGORY));
  assert.deepEqual(INCOME_CATEGORIES, ['💰 主動收入','💲 被動收入','💵 額外獎金','💴 其他']);
  assert.deepEqual(TYPES, ['必要','想要','儲蓄']);
});
test('emptyFinance 每次給新的空物件', () => {
  const a = emptyFinance(), zero = {realEstate:0,fund:0,stock:0,policy:0,car:0,metal:0};
  assert.deepEqual(a, {fixed:[],budgets:{},assets:{start:zero,end:zero},liabilities:{start:[],end:[]},savings:{start:[],end:[]},goals:[]});
  a.fixed.push(1); a.assets.start.fund = 1;
  assert.deepEqual([emptyFinance().fixed.length, emptyFinance().assets.start.fund, a.assets.end.fund], [0,0,0]);
});
test('parseAmount', () => {
  assert.equal(parseAmount('１，２００'), 1200);
  assert.equal(parseAmount(' 99.5 '), 99.5);
  assert.equal(parseAmount('99999999'), 99999999);
  for (const bad of ['', ' ', '0', '-5', '1e9', 'abc', '100000000', '1.234', ',']) assert.equal(parseAmount(bad), null, bad);
});
test('固定支出只算在有記帳且在起訖內的月份', () => {
  assert.equal(monthSummary([], F, '2026-04').expenseTotal, 0);
  assert.equal(monthSummary([e('2026-04-01',100,'🍔 餐食','必要')], F, '2026-04').expenseTotal, 12100);
  assert.equal(monthSummary([e('2026-07-01',100,'🍔 餐食','必要')], F, '2026-07').expenseTotal, 100);
  assert.equal(monthSummary([e('2026-02-01',100,'🍔 餐食','必要')], F, '2026-02').expenseTotal, 100);
  assert.equal(monthSummary([e('2026-06-30',100,'🍔 餐食','必要')], F, '2026-06').expenseTotal, 12100);
});
test('固定支出按週期平均，儲蓄類算進儲蓄，必要想要含固定支出', () => {
  const f = {...emptyFinance(), fixed:[fx(12000,'☂️ 保險','必要',{cycleMonths:12}), fx(3000,SAVING_CATEGORY,'儲蓄'), fx(600,'🛍️ 消費','想要',{cycleMonths:6})]};
  const s = monthSummary([e('2026-01-05',50000,'💰 主動收入','','income')], f, '2026-01');
  assert.equal(s.hasRecord, true);
  assert.deepEqual([s.byCategory['☂️ 保險'],s.saving,s.need,s.want,s.expenseTotal,s.balance], [1000,3000,1000,100,1100,45900]);
});
test('儲蓄投資不算支出，結餘要扣掉', () => {
  const s = monthSummary([e('2026-01-31',1000,'📈 儲蓄投資','儲蓄'), e('2026-01-31',50000,'💰 主動收入','','income'), e('2026-02-01',9,'🍔 餐食','必要')], F, '2026-01');
  assert.deepEqual([s.expenseTotal,s.saving,s.balance,s.remaining['🍔 餐食']], [0,1000,49000,5000]);
  assert.equal(s.incomeByCategory['💰 主動收入'], 50000);
});
test('yearSummary 加總 12 個月', () => {
  const y = yearSummary({'2026-03':[e('2026-03-01',100,'🍔 餐食','必要')], '2026-07':[e('2026-07-01',200,'🍔 餐食','想要')], '2025-03':[e('2025-03-01',999,'🍔 餐食','必要')]}, F, 2026);
  assert.equal(y.months.length, 12);
  assert.deepEqual([y.total.expenseTotal, y.total.byCategory['🍔 餐食'], y.total.byCategory['🏠 生活'], y.total.need, y.total.want, y.total.balance],
    [12300, 300, 12000, 12100, 200, -12300]);
});
test('指標分母為 0 回 null', () => {
  assert.deepEqual(indicators(yearSummary({},F,2026),F),
    {savingRate:null,needRatio:null,wantRatio:null,insTaxRatio:null,freedom:null,emergencyMonths:null,debtRatio:null});
});
test('8 項指標照原表', () => {
  const f = emptyFinance();
  f.assets.end = {...f.assets.end, realEstate:9e6, fund:10000, stock:20000};
  f.savings.end = [{currency:'台幣',amount:30000,rate:1},{currency:'美元',amount:1000,rate:30}];
  f.liabilities.end = [{kind:'信用貸款',total:0,remaining:0,periodsLeft:0,monthly:5000,rate:0,note:''}];
  const month = ym => [e(ym+'-01',50000,'💰 主動收入','','income'), e(ym+'-02',2000,'💲 被動收入','','income'),
    e(ym+'-03',6000,'🍔 餐食','必要'), e(ym+'-04',1000,'🧾 稅賦','必要'), e(ym+'-05',1000,'☂️ 保險','必要'),
    e(ym+'-06',2000,'🛍️ 消費','想要'), e(ym+'-07',13000,SAVING_CATEGORY,'儲蓄')];
  const i = indicators(yearSummary({'2026-01':month('2026-01'),'2026-02':month('2026-02')}, f, 2026), f);
  assert.deepEqual(i, {savingRate:13000/52000, needRatio:8000/52000, wantRatio:2000/52000, insTaxRatio:2000/52000,
    freedom:2000/10000, emergencyMonths:90000/10000, debtRatio:5000/52000});
});
test('netWorth', () => {
  const f = emptyFinance();
  assert.deepEqual(netWorth(f), {start:0,end:0,growth:null});
  f.assets.start.car = 100; f.assets.end.metal = 100;
  f.savings.end = [{currency:'日幣',amount:1000,rate:0.2}];
  f.liabilities.start = [{remaining:300}]; f.liabilities.end = [{remaining:100}];
  assert.deepEqual(netWorth(f), {start:-200,end:200,growth:2});
});
test('goalStats', () => {
  assert.deepEqual(goalStats({target:100,saved:30,monthly:20}), {rate:0.3, monthsLeft:4});
  assert.deepEqual(goalStats({target:100,saved:150,monthly:20}), {rate:1.5, monthsLeft:0});
  assert.deepEqual(goalStats({target:100,saved:30,monthly:0}), {rate:0.3, monthsLeft:null});
  assert.deepEqual(goalStats({target:0,saved:0,monthly:20}), {rate:null, monthsLeft:null});
});
test('money', () => {
  assert.deepEqual([money(1234567.6), money(-1200), money(0), money(-0.2)], ['1,234,568','-1,200','0','0']);
});
test('CSV 不讓公式執行', () => {
  assert.equal(csvCell('=1+1'), `"'=1+1"`);
  for (const s of ['+1','-1','@x','\tx','\rx']) assert.equal(csvCell(s), `"'${s}"`);
  assert.equal(csvCell('他說"好",ok'), '"他說""好"",ok"');
  assert.equal(csvCell(-5), '"-5"');
  // 繞過手法：換行或空白開頭、陣列、全形符號
  for (const s of ['\n=x', ' =x', '\u3000=x', ' \n +x', '\nabc', '＝x', '＋x', '－x', '＠x']) assert.equal(csvCell(s), `"'${s}"`);
  assert.equal(csvCell(['=x']), `"'=x"`);
  assert.equal(csvCell(' 午餐'), '" 午餐"');
});
test('changeFixed：舊的結束於前一個月，新的從 ym 開始', () => {
  const list = [fx(100,'🏠 生活','必要',{id:'a',name:'房租'}), fx(5,'📦 其他','想要',{id:'b'})];
  const next = changeFixed(list, 'a', 120, '2026-05');
  assert.equal(next.length, 3);
  assert.deepEqual([next[0].amount, next[0].startMonth, next[0].endMonth], [100,'2026-01','2026-04']);
  assert.deepEqual([next[1].amount, next[1].startMonth, next[1].endMonth, next[1].name], [120,'2026-05',null,'房租']);
  assert.notEqual(next[1].id, 'a');
  assert.deepEqual(next[2], list[1]);
  assert.deepEqual([list.length, list[0].endMonth], [2, null]); // 不改原陣列
});
test('changeFixed 跨年、原有結束月、起始月、已結束', () => {
  const one = extra => [fx(100,'🏠 生活','必要',{id:'a',...extra})];
  assert.equal(changeFixed(one({}), 'a', 120, '2027-01')[0].endMonth, '2026-12');
  assert.equal(changeFixed(one({endMonth:'2026-09'}), 'a', 120, '2026-05')[1].endMonth, '2026-09');
  for (const ym of ['2026-01','2025-11']) {
    const same = changeFixed(one({}), 'a', 120, ym);
    assert.deepEqual([same.length, same[0].amount, same[0].startMonth, same[0].id], [1,120,'2026-01','a']);
  }
  assert.deepEqual(changeFixed(one({endMonth:'2026-03'}), 'a', 120, '2026-05'), one({endMonth:'2026-03'}));
});
test('changeFixed 改週期：只有新段落用新週期，過去月份不變', () => {
  const fixed = [fx(12000,'☂️ 保險','必要',{id:'a',cycleMonths:12})];
  const next = changeFixed(fixed, 'a', 12000, '2026-05', 1);
  assert.deepEqual(next.map(f => [f.cycleMonths, f.amount]), [[12,12000],[1,12000]]);
  const pay = ym => monthSummary([e(ym+'-01',1,'🍔 餐食','必要')], {...emptyFinance(), fixed: next}, ym).byCategory['☂️ 保險'];
  assert.deepEqual([pay('2026-04'), pay('2026-05')], [1000, 12000]);
  assert.equal(changeFixed(fixed, 'a', 5, '2026-05')[1].cycleMonths, 12); // 舊呼叫方式沿用原週期
  assert.equal(changeFixed(fixed, 'a', 5, '2026-01', 6)[0].cycleMonths, 6);
});

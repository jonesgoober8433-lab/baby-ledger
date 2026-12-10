// 安全規則實測：用真的 Firebase 專案、兩個臨時測試帳號（A、B）加上「未登入」，逐項確認該擋的有擋、該放的有放。
//
// 用法（在 baby-ledger 資料夾裡）：
//   node tools/rules-check.mjs
// 會問你管理員（你自己）的 Email 和密碼；也可以先設好環境變數 ADMIN_EMAIL、ADMIN_PASSWORD。
//
// 前提：config.js 已填 Firebase 設定、firestore.rules 已發布、你的 roles/{uid} 有 admin: true。
// 會做的事：註冊兩個臨時帳號 rules-a-時間@example.com、rules-b-時間@example.com，測完把它們的資料和帳號刪掉。
// 不會動到真正客戶的資料；備份時間（meta/backup）只會原值寫回。
// 每一項印 PASS 或 FAIL，只要有一項 FAIL（或連線出錯）就以非 0 結束。

import config from '../config.js';
import readline from 'node:readline';

const fb = config.firebase;
if (!fb?.apiKey || !fb?.projectId) {
  console.error('config.js 還沒填 Firebase 設定（firebase: null），沒辦法測。請照 README「換成正式模式」先建專案。');
  process.exit(1);
}

const DOCS = `projects/${fb.projectId}/databases/(default)/documents`;
const FIRESTORE = `https://firestore.googleapis.com/v1/${DOCS}`;
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts';

// ---------- 小工具 ----------

async function ask(question, hidden = false) {
  const rl = readline.createInterface({input: process.stdin, output: process.stdout, terminal: true});
  if (hidden) rl._writeToOutput = text => { if (text.includes(question)) rl.output.write(question); };
  const answer = await new Promise(resolve => rl.question(question, resolve));
  rl.close();
  if (hidden) process.stdout.write('\n');
  return answer.trim();
}

async function call(url, {method = 'GET', token, body} = {}) {
  const response = await fetch(url, {
    method,
    headers: {'Content-Type': 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {})},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return {status: response.status, json, text};
}

async function account(action, body) {
  const r = await call(`${AUTH}:${action}?key=${fb.apiKey}`, {method: 'POST', body});
  if (r.status !== 200) throw new Error(`登入服務 ${action} 失敗：${r.json?.error?.message ?? r.text}`);
  return r.json;
}

/** Firestore REST 的值格式 */
class Raw { constructor(value) { this.value = value; } }
const raw = value => new Raw(value);
function encode(v) {
  if (v instanceof Raw) return v.value;
  if (v === null) return {nullValue: null};
  if (typeof v === 'boolean') return {booleanValue: v};
  if (typeof v === 'number') return Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v};
  if (typeof v === 'string') return {stringValue: v};
  if (Array.isArray(v)) return {arrayValue: {values: v.map(encode)}};
  return {mapValue: {fields: fields(v)}};
}
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, encode(v)]));
const fieldPath = (...segments) => segments
  .map(s => /^[A-Za-z_][A-Za-z_0-9]*$/.test(s) ? s : '`' + s.replace(/[\\`]/g, m => '\\' + m) + '`').join('.');
const name = path => `${DOCS}/${path}`;

// 寫入（跟網站用的 SDK 一樣的效果）
const replace = (path, data) => ({update: {name: name(path), fields: fields(data)}});
const patch = (path, data, mask, transforms = []) => ({
  update: {name: name(path), fields: fields(data)},
  updateMask: {fieldPaths: mask},
  ...(transforms.length ? {updateTransforms: transforms} : {}),
});
const remove = path => ({delete: name(path)});

// 網站的寫法
const putEntry = (uid, ym, id, entry) => patch(`users/${uid}/months/${ym}`,
  {entries: {[id]: entry}, touched: id}, [fieldPath('entries', id), 'touched']);
const deleteEntry = (uid, ym, id) => patch(`users/${uid}/months/${ym}`,
  {touched: id}, [fieldPath('entries', id), 'touched']);
const usage = (uid, day, {opens = 1, entries = 0, extra = {}} = {}) => patch(`usage/${uid}`,
  {day, lastAt: Date.now(), ...extra}, ['day', 'lastAt', ...Object.keys(extra)], [
    {fieldPath: 'days', appendMissingElements: {values: [encode(day)]}},
    {fieldPath: 'opens', increment: encode(opens)},
    {fieldPath: 'entries', increment: encode(entries)},
  ]);
const city = (uid, day) => patch(`users/${uid}/data/city`, {last: day}, ['last'],
  [{fieldPath: 'days', appendMissingElements: {values: [encode(day)]}}]);
const finance = (uid, data, mask) => patch(`users/${uid}/data/finance`, data, mask);

const entry = (id, date = '2026-12-10', more = {}) => ({id, kind: 'expense', date, amount: 100,
  category: '🍔 餐食', type: '必要', note: '', method: '', createdAt: Date.now(), ...more});
const member = (user, more = {}) => ({uid: user.uid, name: '規則測試', email: user.email, status: 'pending',
  number: null, createdAt: Date.now(), consentAt: Date.now(), ...more});

// ---------- 測試紀錄 ----------

let failures = 0, passes = 0;
const outcome = status => status === 200 || status === 404 ? '允許' : status === 403 ? '拒絕' : `錯誤 ${status}`;

async function check(label, expected, request) {
  let got, detail = '';
  try {
    const r = await request();
    got = outcome(r.status);
    if (!['允許', '拒絕'].includes(got)) detail = `：${r.json?.error?.message ?? r.text}`.slice(0, 200);
  } catch (error) {
    got = '連線出錯';
    detail = `：${error.message}`;
  }
  if (got === expected) { passes++; console.log(`PASS  ${label}（${expected}）`); }
  else { failures++; console.log(`FAIL  ${label}（應該${expected}，實際${got}${detail}）`); }
}
const allow = (label, request) => check(label, '允許', request);
const deny = (label, request) => check(label, '拒絕', request);
const section = title => console.log(`\n== ${title} ==`);

const get = (path, token) => () => call(`${FIRESTORE}/${path}`, {token});
const list = (path, token) => () => call(`${FIRESTORE}/${path}`, {token});
const commit = (token, ...writes) => () => call(`${FIRESTORE}:commit`, {method: 'POST', token, body: {writes}});

// ---------- 開始 ----------

const adminEmail = process.env.ADMIN_EMAIL || await ask('管理員 Email：');
const adminPassword = process.env.ADMIN_PASSWORD || await ask('管理員密碼（打字不會顯示）：', true);

let admin, A, B;
try {
  const signedIn = await account('signInWithPassword', {email: adminEmail, password: adminPassword, returnSecureToken: true});
  admin = {uid: signedIn.localId, email: signedIn.email, token: signedIn.idToken};
} catch (error) {
  console.error(`管理員登入失敗：${error.message}`);
  process.exit(1);
}
const adminRole = await call(`${FIRESTORE}/roles/${admin.uid}`, {token: admin.token});
if (adminRole.status !== 200 || adminRole.json?.fields?.admin?.booleanValue !== true) {
  console.error(`這個帳號不是管理員：Firestore 的 roles/${admin.uid} 要有 admin: true（布林值）。`);
  process.exit(1);
}

const stamp = Date.now().toString(36);
async function makeUser(tag) {
  const email = `rules-${tag}-${stamp}@example.com`;
  const r = await account('signUp', {email, password: `pw-${stamp}-${tag}-Zz9`, returnSecureToken: true});
  return {uid: r.localId, email: r.email, token: r.idToken};
}

try {
  A = await makeUser('a');
  B = await makeUser('b');
  console.log(`測試帳號：A ${A.email}、B ${B.email}`);
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // 台北日期

  section('未登入：全部拒絕');
  await deny('未登入讀會員資料', get(`members/${A.uid}`));
  await deny('未登入列出會員名單', list('members'));
  await deny('未登入建立會員資料', commit(null, replace(`members/${A.uid}`, member(A))));
  await deny('未登入讀記帳', get(`users/${A.uid}/months/2026-12`));
  await deny('未登入寫記帳', commit(null, putEntry(A.uid, '2026-12', 'e1', entry('e1'))));
  await deny('未登入讀健檢', get(`users/${A.uid}/data/finance`));
  await deny('未登入寫使用次數', commit(null, usage(A.uid, today)));
  await deny('未登入讀管理員名單', get(`roles/${A.uid}`));
  await deny('未登入讀備份時間', get('meta/backup'));

  section('註冊：只能建自己的、只能是待開通、沒有編號');
  await deny('B 幫 A 建會員資料', commit(B.token, replace(`members/${A.uid}`, member(A))));
  await deny('A 註冊時自己設成已開通', commit(A.token, replace(`members/${A.uid}`, member(A, {status: 'approved'}))));
  await deny('A 註冊時自己填編號', commit(A.token, replace(`members/${A.uid}`, member(A, {number: '001'}))));
  await deny('A 註冊時多塞欄位', commit(A.token, replace(`members/${A.uid}`, member(A, {isAdmin: true}))));
  await deny('A 註冊時用別人的 Email', commit(A.token, replace(`members/${A.uid}`, member(A, {email: B.email}))));
  await deny('A 註冊時姓名空白', commit(A.token, replace(`members/${A.uid}`, member(A, {name: ''}))));
  await deny('A 註冊時姓名超過 40 字', commit(A.token, replace(`members/${A.uid}`, member(A, {name: '長'.repeat(41)}))));
  await deny('A 註冊時姓名不是文字', commit(A.token, replace(`members/${A.uid}`, member(A, {name: 123}))));
  await allow('A 正常註冊', commit(A.token, replace(`members/${A.uid}`, member(A))));
  await allow('B 正常註冊', commit(B.token, replace(`members/${B.uid}`, member(B))));
  await deny('A 再寫一次自己的會員資料（改姓名）', commit(A.token, replace(`members/${A.uid}`, member(A, {name: '改名'}))));

  section('待開通：讀得到自己，寫不進記帳，可以記使用次數');
  await allow('A 讀自己的會員資料', get(`members/${A.uid}`, A.token));
  await deny('A 讀 B 的會員資料', get(`members/${B.uid}`, A.token));
  await deny('A 列出會員名單', list('members', A.token));
  await deny('待開通 A 寫記帳', commit(A.token, putEntry(A.uid, '2026-12', 'e1', entry('e1'))));
  await deny('待開通 A 寫健檢', commit(A.token, finance(A.uid, {budgets: {food: 1}}, ['budgets.food'])));
  await deny('待開通 A 拿建材', commit(A.token, city(A.uid, today)));
  await allow('待開通 A 記開啟次數（第一次）', commit(A.token, usage(A.uid, today)));
  await allow('待開通 A 記開啟次數（再一次）', commit(A.token, usage(A.uid, today)));
  await deny('A 開啟次數一次加 5', commit(A.token, usage(A.uid, today, {opens: 5})));
  await deny('A 使用次數塞別的欄位', commit(A.token, usage(A.uid, today, {extra: {status: 'approved'}})));
  await deny('A 使用次數日期格式不對', commit(A.token, usage(A.uid, '2026/12/10')));
  await deny('A 把使用天數清空', commit(A.token, patch(`usage/${A.uid}`, {days: []}, ['days'])));
  await deny('A 寫 B 的使用次數', commit(A.token, usage(B.uid, today)));
  await deny('A 自己改成已開通', commit(A.token, patch(`members/${A.uid}`, {status: 'approved'}, ['status'])));
  await deny('A 自己填編號', commit(A.token, patch(`members/${A.uid}`, {number: '001'}, ['number'])));
  await deny('A 刪掉自己的會員資料', commit(A.token, remove(`members/${A.uid}`)));
  await allow('A 讀自己的管理員身分（不存在也算允許）', get(`roles/${A.uid}`, A.token));
  await deny('A 把自己設成管理員', commit(A.token, replace(`roles/${A.uid}`, {admin: true})));
  await deny('A 讀備份時間', get('meta/backup', A.token));
  await deny('A 寫備份時間', commit(A.token, replace('meta/backup', {at: 1})));

  section('管理員：只能改狀態與編號');
  await deny('管理員把狀態設成亂寫的值', commit(admin.token, patch(`members/${A.uid}`, {status: 'boss'}, ['status'])));
  await deny('管理員改會員 Email', commit(admin.token, patch(`members/${A.uid}`, {email: 'x@example.com'}, ['email'])));
  await deny('管理員編號填非數字', commit(admin.token, patch(`members/${A.uid}`, {number: 'abc'}, ['number'])));
  await deny('管理員從網站把 B 設成管理員（roles 不能寫）', commit(admin.token, replace(`roles/${B.uid}`, {admin: true})));
  await allow('管理員開通 A 並填編號', commit(admin.token, patch(`members/${A.uid}`, {status: 'approved', number: '901'}, ['status', 'number'])));
  await allow('管理員開通 B', commit(admin.token, patch(`members/${B.uid}`, {status: 'approved'}, ['status'])));
  await deny('已開通 A 自己清掉編號', commit(A.token, patch(`members/${A.uid}`, {number: null}, ['number'])));

  section('已開通：記帳');
  await allow('A 記一筆', commit(A.token, putEntry(A.uid, '2026-12', 'e1', entry('e1'))));
  await allow('A 讀自己的這個月', get(`users/${A.uid}/months/2026-12`, A.token));
  await allow('A 記收入（小數金額）', commit(A.token, putEntry(A.uid, '2026-12', 'e2',
    entry('e2', '2026-12-11', {kind: 'income', amount: 12.5, category: '💰 主動收入', type: ''}))));
  await allow('B 記一筆', commit(B.token, putEntry(B.uid, '2026-12', 'b1', entry('b1'))));
  await deny('A 讀 B 的記帳', get(`users/${B.uid}/months/2026-12`, A.token));
  await deny('A 列出 B 的所有月份', list(`users/${B.uid}/months`, A.token));
  await deny('B 讀 A 的記帳', get(`users/${A.uid}/months/2026-12`, B.token));
  await deny('B 寫進 A 的記帳', commit(B.token, putEntry(A.uid, '2026-12', 'x1', entry('x1'))));
  await deny('金額是文字', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: '100'}))));
  await deny('金額是 0', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: 0}))));
  await deny('金額是負數', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: -5}))));
  await deny('金額一億以上', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: 100000000}))));
  await deny('金額是 NaN', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: raw({doubleValue: 'NaN'})}))));
  await deny('金額是無限大', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {amount: raw({doubleValue: 'Infinity'})}))));
  await deny('日期不在這個月份', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-11-30'))));
  await deny('日期格式不對', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-1'))));
  await deny('日期是數字', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', 20261210))));
  await deny('收支種類亂寫', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {kind: 'hack'}))));
  await deny('紀錄多塞欄位', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {status: 'approved'}))));
  await deny('紀錄缺類別', commit(A.token, putEntry(A.uid, '2026-12', 'e3', (({category, ...e}) => e)(entry('e3')))));
  await deny('類別超過 40 字', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {category: '字'.repeat(41)}))));
  await deny('備註超過 200 字', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {note: '字'.repeat(201)}))));
  await deny('備註不是文字', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('e3', '2026-12-10', {note: 5}))));
  await deny('紀錄裡的 id 跟欄位名稱不同', commit(A.token, putEntry(A.uid, '2026-12', 'e3', entry('zz'))));
  await deny('touched 跟實際寫的那筆不同', commit(A.token, patch(`users/${A.uid}/months/2026-12`,
    {entries: {e3: entry('e3')}, touched: 'e1'}, [fieldPath('entries', 'e3'), 'touched'])));
  await deny('一次寫兩筆', commit(A.token, patch(`users/${A.uid}/months/2026-12`,
    {entries: {e3: entry('e3'), e4: entry('e4')}, touched: 'e3'}, [fieldPath('entries', 'e3'), fieldPath('entries', 'e4'), 'touched'])));
  await deny('整份月份覆蓋（會刪掉其他筆）', commit(A.token, replace(`users/${A.uid}/months/2026-12`,
    {entries: {e3: entry('e3')}, touched: 'e3'})));
  await deny('月份文件名稱不對（2026-13）', commit(A.token, putEntry(A.uid, '2026-13', 'e3', entry('e3', '2026-13-01'))));
  await deny('月份文件多塞欄位', commit(A.token, patch(`users/${A.uid}/months/2026-12`,
    {entries: {e3: entry('e3')}, touched: 'e3', status: 'x'}, [fieldPath('entries', 'e3'), 'touched', 'status'])));
  await allow('A 刪一筆', commit(A.token, deleteEntry(A.uid, '2026-12', 'e2')));
  await allow('A 換月份（同一批：寫 11 月＋刪 12 月）', commit(A.token,
    putEntry(A.uid, '2026-11', 'e1', entry('e1', '2026-11-30')), deleteEntry(A.uid, '2026-12', 'e1')));
  await deny('A 刪掉整個月份文件', commit(A.token, remove(`users/${A.uid}/months/2026-11`)));
  await deny('管理員寫客戶的記帳', commit(admin.token, putEntry(A.uid, '2026-11', 'm1', entry('m1', '2026-11-01'))));
  await allow('管理員讀客戶的記帳', get(`users/${A.uid}/months/2026-11`, admin.token));
  await allow('管理員列出客戶的所有月份', list(`users/${A.uid}/months`, admin.token));

  section('已開通：健檢、城市');
  await allow('A 存預算', commit(A.token, finance(A.uid, {budgets: {'🍔 餐食': 5000}}, [fieldPath('budgets', '🍔 餐食')])));
  await allow('A 存一筆固定支出', commit(A.token, finance(A.uid,
    {fixed: {f1: {id: 'f1', name: '房租', amount: 1, cycleMonths: 1, pos: 1}}}, [fieldPath('fixed', 'f1')])));
  await deny('健檢多塞最上層欄位', commit(A.token, finance(A.uid, {status: 'approved'}, ['status'])));
  await deny('健檢的區塊不是物件', commit(A.token, finance(A.uid, {goals: 'x'}, ['goals'])));
  await deny('B 讀 A 的健檢', get(`users/${A.uid}/data/finance`, B.token));
  await deny('B 寫 A 的健檢', commit(B.token, finance(A.uid, {budgets: {x: 1}}, ['budgets.x'])));
  await deny('管理員寫客戶的健檢', commit(admin.token, finance(A.uid, {budgets: {x: 1}}, ['budgets.x'])));
  await allow('管理員讀客戶的健檢', get(`users/${A.uid}/data/finance`, admin.token));
  await allow('A 拿今天的建材', commit(A.token, city(A.uid, today)));
  await allow('A 同一天再拿一次（不會重複）', commit(A.token, city(A.uid, today)));
  await deny('建材日期格式不對', commit(A.token, city(A.uid, 'today')));
  await deny('A 把建材清空', commit(A.token, patch(`users/${A.uid}/data/city`, {days: [], last: today}, ['days', 'last'])));
  await deny('建材一次塞兩天', commit(A.token, patch(`users/${A.uid}/data/city`, {last: '2026-01-01'}, ['last'],
    [{fieldPath: 'days', appendMissingElements: {values: [encode('2026-01-01'), encode('2026-01-02')]}}])));
  await deny('建材多塞欄位', commit(A.token, patch(`users/${A.uid}/data/city`, {last: today, x: 1}, ['last', 'x'])));
  await deny('B 讀 A 的建材', get(`users/${A.uid}/data/city`, B.token));
  await deny('管理員幫客戶加建材', commit(admin.token, city(A.uid, '2026-01-03')));

  section('停用：寫不進，讀得到舊資料');
  await allow('管理員停用 A', commit(admin.token, patch(`members/${A.uid}`, {status: 'disabled'}, ['status'])));
  await deny('停用後 A 記帳', commit(A.token, putEntry(A.uid, '2026-11', 'e9', entry('e9', '2026-11-02'))));
  await deny('停用後 A 刪帳', commit(A.token, deleteEntry(A.uid, '2026-11', 'e1')));
  await deny('停用後 A 存健檢', commit(A.token, finance(A.uid, {budgets: {x: 2}}, ['budgets.x'])));
  await deny('停用後 A 拿建材', commit(A.token, city(A.uid, '2026-01-04')));
  await deny('停用後 A 自己恢復', commit(A.token, patch(`members/${A.uid}`, {status: 'approved'}, ['status'])));
  await allow('停用後 A 讀自己的舊帳', get(`users/${A.uid}/months/2026-11`, A.token));
  await allow('停用後 A 還能記開啟次數', commit(A.token, usage(A.uid, today)));

  section('沒寫在規則裡的路徑一律拒絕、看不到別人');
  await deny('A 寫 users/A/data/other', commit(A.token, replace(`users/${A.uid}/data/other`, {x: 1})));
  await deny('A 讀 users/A/data/other', get(`users/${A.uid}/data/other`, A.token));
  await deny('A 寫 users/A 本身', commit(A.token, replace(`users/${A.uid}`, {x: 1})));
  await deny('A 讀 users/A 本身', get(`users/${A.uid}`, A.token));
  await deny('A 寫 foo/x', commit(A.token, replace('foo/x', {x: 1})));
  await deny('A 讀 foo/x', get('foo/x', A.token));
  await deny('未登入讀 foo/x', get('foo/x'));
  await deny('管理員寫 foo/x', commit(admin.token, replace('foo/x', {x: 1})));
  await deny('管理員寫 users/A/data/other', commit(admin.token, replace(`users/${A.uid}/data/other`, {x: 1})));
  await deny('A 讀 B 的使用次數', get(`usage/${B.uid}`, A.token));
  await deny('A 讀 B 的管理員身分', get(`roles/${B.uid}`, A.token));
  await deny('A 列出管理員名單', list('roles', A.token));
  await deny('A 讀 B 的建材', get(`users/${B.uid}/data/city`, A.token));
  await deny('A 讀 B 的健檢', get(`users/${B.uid}/data/finance`, A.token));
  await deny('B 讀 A 的使用次數', get(`usage/${A.uid}`, B.token));

  section('管理員其他');
  await allow('管理員列出會員名單', list('members', admin.token));
  await allow('管理員列出管理員名單', list('roles', admin.token));
  await allow('管理員讀使用次數', get(`usage/${A.uid}`, admin.token));
  await deny('管理員改客戶的使用次數', commit(admin.token, usage(A.uid, today)));
  await allow('管理員讀備份時間', get('meta/backup', admin.token));
  const backup = await call(`${FIRESTORE}/meta/backup`, {token: admin.token});
  const at = backup.json?.fields?.at;
  if (at) await allow('管理員寫備份時間（原值寫回）', commit(admin.token, {update: {name: name('meta/backup'), fields: {at}}}));
  else console.log('（略過）還沒有備份時間，不寫入，免得後台以為已經備份過');
  await deny('A 刪掉自己的使用次數', commit(A.token, remove(`usage/${A.uid}`)));
  await deny('B 刪掉 A 的健檢', commit(B.token, remove(`users/${A.uid}/data/finance`)));
} catch (error) {
  failures++;
  console.log(`FAIL  測試中途出錯：${error.message}`);
} finally {
  section('清掉測試資料');
  for (const user of [A, B].filter(Boolean)) {
    const months = await call(`${FIRESTORE}/users/${user.uid}/months`, {token: admin.token}).catch(() => null);
    const docs = (months?.json?.documents ?? []).map(d => d.name.slice(DOCS.length + 1));
    for (const path of [...docs, `users/${user.uid}/data/finance`, `users/${user.uid}/data/city`, `usage/${user.uid}`, `members/${user.uid}`]) {
      await allow(`管理員刪除 ${path.replace(user.uid, user === A ? 'A' : 'B')}`, commit(admin.token, remove(path)));
    }
    try { await account('delete', {idToken: user.token}); console.log(`已刪除測試帳號 ${user.email}`); }
    catch (error) { console.log(`測試帳號 ${user.email} 沒刪掉，請到 Firebase 主控台 Authentication 手動刪：${error.message}`); }
  }
  console.log(`\n結果：${passes} 項 PASS、${failures} 項 FAIL`);
  process.exitCode = failures ? 1 : 0;
}

// 正式模式：Firebase 登入（Email＋密碼）＋ Firestore 資料庫。介面跟 store-demo.js 一樣，說明在 store.js。
//
// 資料放哪裡（安全規則在 firestore.rules）：
//   members/{uid}                 會員資料（姓名、Email、status、number）
//   roles/{uid}                   {admin: true} 才是管理員；只能在 Firebase 主控台加
//   usage/{uid}                   使用天數、開啟次數、記帳筆數
//   users/{uid}/months/{YYYY-MM}  {entries: {id: 紀錄}, touched: 這次動到的 id}
//   users/{uid}/data/finance      財務健檢（清單改存成「以 id／名稱為鍵」的物件，見下面 financeChanges）
//   users/{uid}/data/city         {days: [拿到建材的日期], last: 這次加的日期}
//   meta/backup                   {at: 上次全部備份的時間}
//
// 離線：手機顯示沒有網路時，store.js 的 onlineOnly 直接擋下客戶的寫入。訊號差但還算「有網路」時，
//   資料庫開了手機本機暫存，寫入只要存進本機就回報成功（不等伺服器），網路回來自己送出。
//   之後如果伺服器拒絕（例如帳號被停用），會透過 onWriteError 通知畫面。
// 讀取：先問伺服器，3 秒沒回就用本機暫存，不會卡在「讀取中」。
//
// 這個檔案上面一段是純函式（node 測得到），Firebase 套件只在 firebaseStore() 裡從 CDN 載入。

import {emptyFinance} from './calc.js';
import {taipeiDate} from './city.js';

export const SDK_URL = 'https://www.gstatic.com/firebasejs/10.12.2/';
const STATUSES = ['pending', 'approved', 'disabled'];
const SLOW_MS = 3000;
export const LEFT_ON_DEVICE = '這台裝置的記帳暫存沒清掉（可能還開著別的分頁）。共用裝置請關掉所有分頁再登出一次';
export const UNSENT_KEPT = '還有資料沒送出，先留在這台裝置；連上網路後再登入一次就會送出';
export const SERVER_ONLY = '要連上網路才能讀名單／備份';
export const FIRST_TIME_ONLINE = '第一次在這台裝置用財務健檢，要先連上網路';
const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ENTRY_KEYS = ['id', 'kind', 'date', 'amount', 'category', 'type', 'note', 'method', 'createdAt'];

const cleanEmail = email => String(email ?? '').trim().toLowerCase();
const isObj = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---------- 錯誤訊息：一律可以直接顯示的中文 ----------

const MESSAGES = {
  'auth/invalid-credential': 'Email 或密碼不對',
  'auth/invalid-login-credentials': 'Email 或密碼不對',
  'auth/wrong-password': 'Email 或密碼不對',
  'auth/user-not-found': 'Email 或密碼不對',
  'auth/email-already-in-use': '這個 Email 已經註冊過了',
  'auth/weak-password': '密碼至少 6 個字',
  'auth/invalid-email': 'Email 格式不對',
  'auth/missing-email': 'Email 格式不對',
  'auth/missing-password': '請填寫密碼',
  'auth/too-many-requests': '嘗試太多次，請稍後再試',
  'auth/network-request-failed': '連不上網路，請檢查網路後再試',
  'auth/user-disabled': '這個登入帳號已被停用，請傳訊息給 Edward',
  'auth/operation-not-allowed': '還沒開啟 Email 登入，請告訴 Edward',
  'auth/unauthorized-domain': '這個網址還沒加進 Firebase 授權網域，請告訴 Edward',
  'auth/unauthorized-continue-uri': '這個網址還沒加進 Firebase 授權網域，請告訴 Edward',
  'auth/invalid-api-key': '網站的 Firebase 設定不對，請告訴 Edward',
  'auth/requires-recent-login': '請登出再登入一次',
  'permission-denied': '沒有權限',
  'unauthenticated': '請重新登入',
  'unavailable': '連不上網路，請稍後再試',
  'deadline-exceeded': '網路太慢，請稍後再試',
  'resource-exhausted': '今天的免費額度用完了，請明天再試',
  'not-found': '找不到資料',
  'failed-precondition': '資料庫還沒設定好，請告訴 Edward',
  'invalid-argument': '資料格式不對',
  'cancelled': '動作被中斷了，請再試一次',
};

/** Firebase 的錯誤 → 中文 Error；本來就是中文的（我們自己丟的）原樣回傳 */
export function toChinese(error) {
  const code = String(error?.code ?? '');
  if (!code) return error instanceof Error ? error : new Error(String(error ?? '出了點問題，請稍後再試'));
  if (MESSAGES[code]) return Object.assign(new Error(MESSAGES[code]), {code});
  if (code.startsWith('auth/api-key-not-valid')) return Object.assign(new Error(MESSAGES['auth/invalid-api-key']), {code});
  return Object.assign(new Error(`出了點問題，請稍後再試（${code}）`), {code});
}

const isOffline = error => ['unavailable', 'deadline-exceeded'].includes(error?.code)
  || /offline/i.test(String(error?.message ?? ''));

// ---------- 記帳紀錄 ----------

/** 只留規則允許的欄位；id 或日期不對就丟錯（訊息跟示範模式一樣） */
export function pickEntry(entry) {
  if (!entry?.id || !ENTRY_ID.test(String(entry.id)) || !DAY.test(String(entry.date ?? ''))) {
    throw new Error('紀錄缺少編號或日期格式不對');
  }
  return Object.fromEntries(ENTRY_KEYS.filter(k => entry[k] !== undefined).map(k => [k, entry[k]]));
}

export const sortEntries = list => list.filter(isObj)
  .sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.createdAt ?? 0) - (b.createdAt ?? 0));

// ---------- 財務健檢：跨裝置合併 ----------
//
// 畫面每次送來的是某幾個大區塊（fixed、budgets…）的「整份目前內容」。如果整塊蓋上去，
// 一台還開著舊畫面的手機只改了一格，就會把另一台手機在同一區塊改的其他東西全部蓋掉。
//
// 做法：存進資料庫時把清單改成「以 id（或名稱）為鍵的物件」，再跟「這台裝置上次讀到／寫入的內容」
// 比較，只寫有變的那幾項（例如 fixed.<id>、budgets.<類別>、assets.end.fund）；這台裝置刪掉的項目
// 才刪除。這台裝置根本沒看過的項目（別台新加的）不會被動到。
//
// 限制（照實寫）：
//   - 合併的最小單位是「一項」：同一筆固定支出、同一個預算類別、同一種負債、同一個幣別、同一個目標。
//     兩台裝置同時改「同一項」裡的不同欄位，後存的整項蓋掉先存的。
//   - 一台刪掉某項、另一台（還沒重新讀）又改了那一項，那一項會被救回來。
//   - 寫入之後如果被伺服器拒絕（例如帳號停用），這台裝置會以為已經存過；重新整理就會重新讀。
//   - 比較的基準一定要是真的讀到的內容（伺服器或本機暫存）。新裝置離線又沒有暫存時，基準是「不知道」，
//     這時一律不寫：資產是固定欄位，從空白比較會把沒改的每一格都寫成 0，蓋掉雲端的資料。

const FIN_KEYS = ['fixed', 'budgets', 'assets', 'liabilities', 'savings', 'goals'];
const DEPTH = {fixed: 1, budgets: 1, assets: 2, liabilities: 2, savings: 2, goals: 1};
export const DELETE = Symbol('delete');

const stable = value => JSON.stringify(value, (key, v) =>
  isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const same = (a, b) => stable(a) === stable(b);

const byKey = (list, field) => Object.fromEntries((Array.isArray(list) ? list : [])
  .filter(x => isObj(x) && typeof x[field] === 'string' && x[field])
  .map(x => [x[field], x]));

/** 固定支出的排列順序：舊的項目保留原本的位置數字，新的插在前後兩項中間，不必重寫其他項 */
function withPositions(list, base) {
  const items = (Array.isArray(list) ? list : []).filter(f => isObj(f) && typeof f.id === 'string' && f.id);
  const known = id => isObj(base?.[id]) && typeof base[id].pos === 'number' ? base[id].pos : undefined;
  const out = {};
  let prev = 0;
  items.forEach((f, i) => {
    let pos = known(f.id);
    if (pos === undefined || pos <= prev) {
      const next = items.slice(i + 1).map(x => known(x.id)).find(p => p !== undefined && p > prev);
      pos = next === undefined ? prev + 1 : (prev + next) / 2;
    }
    const {pos: _ignored, ...rest} = f;
    out[f.id] = {...rest, pos};
    prev = pos;
  });
  return out;
}

/** 畫面的某一區塊 → 資料庫裡的樣子 */
export function storedSection(key, value, base) {
  switch (key) {
    case 'fixed': return withPositions(value, base);
    case 'budgets': return isObj(value) ? {...value} : {};
    case 'assets': return {start: {...value?.start}, end: {...value?.end}};
    case 'liabilities': return {start: byKey(value?.start, 'kind'), end: byKey(value?.end, 'kind')};
    case 'savings': return {start: byKey(value?.start, 'currency'), end: byKey(value?.end, 'currency')};
    case 'goals': return byKey(value, 'name');
    default: throw new Error('資料格式不對');
  }
}

/** 資料庫裡的樣子 → 畫面用的 Finance */
export function readFinance(doc) {
  const d = isObj(doc) ? doc : {};
  const base = emptyFinance();
  const values = value => Object.values(isObj(value) ? value : {}).filter(isObj);
  return {
    fixed: values(d.fixed)
      .sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || String(a.id).localeCompare(String(b.id)))
      .map(({pos, ...f}) => f),
    budgets: isObj(d.budgets) ? {...d.budgets} : {},
    assets: {start: {...base.assets.start, ...d.assets?.start}, end: {...base.assets.end, ...d.assets?.end}},
    liabilities: {start: values(d.liabilities?.start), end: values(d.liabilities?.end)},
    savings: {start: values(d.savings?.start), end: values(d.savings?.end)},
    goals: values(d.goals),
  };
}

function diff(base, next, depth, path, out) {
  if (depth === 0) {
    if (!same(base, next)) out.push([path, next]);
    return;
  }
  const b = isObj(base) ? base : {}, n = isObj(next) ? next : {};
  for (const key of new Set([...Object.keys(b), ...Object.keys(n)])) {
    if (!(key in n)) out.push([[...path, key], DELETE]);
    else diff(b[key], n[key], depth - 1, [...path, key], out);
  }
}

/**
 * base：這台裝置上次讀到／寫入的資料庫內容；partial：畫面送來的區塊。
 * 回傳 changes：[[欄位路徑陣列, 新值 或 DELETE]]；next：寫入後的新 base
 */
export function financeChanges(base, partial) {
  const changes = [], next = {...(isObj(base) ? base : {})};
  for (const key of Object.keys(partial ?? {})) {
    if (!FIN_KEYS.includes(key)) throw new Error('資料格式不對');
    const stored = storedSection(key, partial[key], next[key]);
    diff(next[key], stored, DEPTH[key], [key], changes);
    next[key] = stored;
  }
  return {changes, next};
}

// ---------- 正式模式 ----------

/** sdk：測試用，可以塞假的 {app, auth, firestore} 模組；平常從 CDN 載入 */
export async function firebaseStore(config, sdk = null) {
  let appM, authM, fsM;
  try {
    [appM, authM, fsM] = sdk ? [sdk.app, sdk.auth, sdk.firestore] : await Promise.all([
      import(`${SDK_URL}firebase-app.js`),
      import(`${SDK_URL}firebase-auth.js`),
      import(`${SDK_URL}firebase-firestore.js`),
    ]);
  } catch (error) {
    console.error(error);
    throw new Error('連不上 Firebase，請檢查網路後重新整理');
  }
  const app = appM.initializeApp(config.firebase);
  const auth = authM.getAuth(app);
  auth.languageCode = 'zh-TW'; // 重設密碼信用中文

  // 登出時會清掉本機暫存並關掉資料庫連線，下次要用再重新開
  let db = null;
  const fdb = () => db ??= openDb();
  function openDb() {
    const settings = {
      ignoreUndefinedProperties: true,
      localCache: fsM.persistentLocalCache({tabManager: fsM.persistentMultipleTabManager()}),
    };
    try { return fsM.initializeFirestore(app, settings); }
    catch (error) { console.warn(error); return fsM.getFirestore(app); }
  }
  const ref = (...path) => fsM.doc(fdb(), ...path);
  const col = (...path) => fsM.collection(fdb(), ...path);
  const monthRef = (uid, ym) => ref('users', uid, 'months', ym);
  const financeRef = uid => ref('users', uid, 'data', 'finance');
  const cityRef = uid => ref('users', uid, 'data', 'city');

  // ----- 讀：先問伺服器，太慢或離線就用本機暫存 -----

  // offline：連不上、這台裝置也沒看過這份資料時的替代值；沒給就丟「連不上網路」
  async function fresh(server, cache, offline) {
    const asked = server().then(value => ({value}), error => ({error}));
    const first = await Promise.race([asked, sleep(SLOW_MS).then(() => null)]);
    if (first?.value) return first.value;
    if (first && !isOffline(first.error)) throw toChinese(first.error);
    try { return await cache(); } catch {}
    const last = await asked;
    if (last.value) return last.value;
    if (offline && isOffline(last.error)) return offline;
    throw toChinese(last.error);
  }
  const readDoc = r => fresh(() => fsM.getDoc(r), () => fsM.getDocFromCache(r));

  // 管理員（名單、看客戶、備份）只讀伺服器：用暫存可能缺人缺月，備份卻被當成完整
  async function serverOnly(task) {
    try { return await task(); }
    catch (error) { throw isOffline(error) ? new Error(SERVER_ONLY) : toChinese(error); }
  }
  const adminDoc = r => serverOnly(() => fsM.getDocFromServer(r));
  const adminDocs = q => serverOnly(() => fsM.getDocsFromServer(q));
  // 自己的記帳、健檢、城市：離線又沒看過（例如離線時進到新的月份）就當成還沒有資料，
  // 記帳才不會因為「讀不到這個月」而存不進去。健檢例外：讀到 NOTHING 只能拿來顯示，
  // 不能當存檔的基準（見 getFinance／saveFinance）。
  const NOTHING = {exists: () => false, data: () => undefined};
  const readOwn = r => fresh(() => fsM.getDoc(r), () => fsM.getDocFromCache(r), NOTHING);

  // ----- 寫：存進本機就回報成功；伺服器之後拒絕的話通知畫面 -----

  const writeErrorListeners = new Set();
  const tell = text => writeErrorListeners.forEach(fn => { try { fn(text); } catch (e) { console.error(e); } });
  function reportWriteError(error) {
    console.error(error);
    tell(`有資料沒存進雲端（${toChinese(error).message}），請重新整理再看看`);
  }
  async function commitLocal(task, barrier) {
    let acked;
    try { acked = task(); } catch (error) { throw toChinese(error); }
    acked.catch(reportWriteError);
    // 資料庫的動作一個接一個排隊：這個讀取排在寫入後面，它回來時寫入已經存進本機了
    try { await fsM.getDocFromCache(barrier); } catch {}
  }
  const setFields = (r, data, fields) =>
    commitLocal(() => fsM.setDoc(r, data, {mergeFields: fields}), r);

  // ----- 目前登入的人 -----

  let current = null, settled = false, registering = false;
  let memberOff = null, authGen = 0, offlineTimer = null;
  const listeners = new Set();
  const waiters = new Set();
  let financeBase = null; // {uid, data}：這台裝置上次真的讀到／寫入的健檢內容；null＝不知道，不能存
  let memberMiss = null;   // 註冊中收到的「沒有會員資料」，註冊結束再處理

  function notify(listener) {
    const snapshot = JSON.stringify(current);
    if (snapshot === listener.last) return;
    listener.last = snapshot;
    listener.fn(current);
  }
  function setCurrent(member) {
    current = member;
    settled = true;
    listeners.forEach(notify);
    for (const waiter of [...waiters]) if (waiter.test(current)) { waiters.delete(waiter); waiter.resolve(current); }
  }
  function until(test, ms = 15000) {
    if (settled && test(current)) return Promise.resolve(current);
    return new Promise(resolve => {
      const waiter = {test, resolve};
      waiters.add(waiter);
      setTimeout(() => { if (waiters.delete(waiter)) resolve(current); }, ms);
    });
  }

  const placeholder = (user, isAdmin, status) => ({uid: user.uid, name: '', email: user.email ?? '', status,
    number: null, createdAt: 0, consentAt: 0, isAdmin});

  /** 會員資料的監聽回答「沒有」：fromCache＝只是本機沒有、伺服器還沒回 */
  function noMember(user, isAdmin, gen, fromCache) {
    if (fromCache) {
      // 先等一下，真的連不上才說
      clearTimeout(offlineTimer);
      offlineTimer = setTimeout(() => {
        if (gen === authGen && current?.uid !== user.uid) setCurrent(placeholder(user, isAdmin, 'offline'));
      }, 8000);
      return;
    }
    clearTimeout(offlineTimer);
    setCurrent(placeholder(user, isAdmin, 'missing')); // 伺服器說：有登入帳號、沒有會員資料
  }

  function watchMember(user, isAdmin, gen) {
    clearTimeout(offlineTimer);
    memberOff = fsM.onSnapshot(ref('members', user.uid), snap => {
      if (gen !== authGen) return;
      if (!snap.exists()) {
        // 註冊中：會員資料馬上就寫進來，先記著，註冊結束還是沒有才處理
        if (registering) return void (memberMiss = {user, isAdmin, gen, fromCache: snap.metadata.fromCache});
        return noMember(user, isAdmin, gen, snap.metadata.fromCache);
      }
      memberMiss = null;
      clearTimeout(offlineTimer);
      const data = snap.data();
      setCurrent({...data, uid: user.uid, isAdmin});
      // 管理員自己的會員資料直接開通，用前台記帳才不會卡在「等候開通」
      if (isAdmin && data.status !== 'approved') {
        commitLocal(() => fsM.updateDoc(ref('members', user.uid), {status: 'approved'}), ref('members', user.uid))
          .catch(error => console.warn(error));
      }
    }, error => {
      console.warn(error);
      // 被規則擋（例如規則還沒發布）不是網路問題，畫面要說清楚
      if (gen === authGen) setCurrent(placeholder(user, isAdmin, error?.code === 'permission-denied' ? 'denied' : 'offline'));
    });
  }

  authM.onAuthStateChanged(auth, async user => {
    const gen = ++authGen;
    memberOff?.();
    memberOff = null;
    clearTimeout(offlineTimer);
    financeBase = null;
    memberMiss = null;
    if (!user) return setCurrent(null);
    let isAdmin = false;
    try {
      const role = await readDoc(ref('roles', user.uid));
      isAdmin = role.exists() && role.data().admin === true;
    } catch (error) { console.warn(error); }
    if (gen !== authGen) return;
    watchMember(user, isAdmin, gen);
  });

  // ----- 權限預先檢查（真正擋人的是安全規則；這裡讓訊息跟示範模式一樣、而且離線也馬上知道） -----

  const deny = (message = '沒有權限') => { throw new Error(message); };
  const signedInUid = () => auth.currentUser?.uid ?? null;
  const requireSelf = uid => { if (!current || current.uid !== uid || signedInUid() !== uid) deny(); };
  const requireRead = uid => { if (!current?.isAdmin) requireSelf(uid); };
  const requireAdmin = () => { if (!current?.isAdmin) deny(); };
  const requireWrite = uid => {
    requireSelf(uid);
    const {status} = current;
    if (status !== 'approved') deny(status === 'disabled' ? '帳號已停用' : '帳號還沒開通');
  };

  // ----- 登出：沒有待送資料就清掉這台裝置上的暫存（共用電腦不留帳） -----

  async function waitSynced() {
    if (!db) return false;
    let synced = false;
    try {
      synced = await Promise.race([fsM.waitForPendingWrites(db).then(() => true), sleep(3000).then(() => false)]);
    } catch (error) { console.warn(error); }
    return synced;
  }
  async function clearCache() {
    const old = db;
    db = null;
    try {
      await fsM.terminate(old);
      await fsM.clearIndexedDbPersistence(old);
    } catch (error) {
      console.warn(error);
      tell(LEFT_ON_DEVICE);
    }
  }

  const newMember = (user, name, now) => ({uid: user.uid, name, email: user.email ?? '', status: 'pending',
    number: null, createdAt: now, consentAt: now});

  function checkName(name) {
    name = String(name ?? '').trim();
    if (!name) throw new Error('請填寫姓名');
    if (name.length > 40) throw new Error('姓名最多 40 個字');
    return name;
  }

  const store = {
    mode: 'firebase',

    onAuth(fn) {
      const listener = {fn, last: undefined};
      listeners.add(listener);
      queueMicrotask(() => { if (settled && listeners.has(listener)) notify(listener); });
      return () => listeners.delete(listener);
    },

    /** fn(中文訊息)：存進本機後伺服器才拒絕的寫入，以及登出時暫存沒清掉的提醒 */
    onWriteError(fn) {
      writeErrorListeners.add(fn);
      return () => writeErrorListeners.delete(fn);
    },

    async register({name, email, password}) {
      name = checkName(name);
      email = cleanEmail(email);
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('Email 格式不對');
      if (String(password ?? '').length < 6) throw new Error('密碼至少 6 個字');
      registering = true;
      let user;
      try {
        ({user} = await authM.createUserWithEmailAndPassword(auth, email, password));
        const member = newMember(user, name, Date.now());
        await commitLocal(() => fsM.setDoc(ref('members', user.uid), member), ref('members', user.uid));
        return {...member, isAdmin: false};
      } catch (error) {
        throw toChinese(error);
      } finally {
        registering = false;
        // 註冊中監聽已經回答過「沒有」、之後也沒等到會員資料：照一般規則處理
        // （伺服器說沒有才顯示「找不到會員資料」）。還沒回答的就繼續等監聽，不靠計時器猜。
        const miss = memberMiss;
        memberMiss = null;
        if (miss && miss.user.uid === user?.uid && miss.gen === authGen && current?.uid !== user.uid) {
          noMember(miss.user, miss.isAdmin, miss.gen, miss.fromCache);
        }
      }
    },

    /** 有登入帳號但會員資料不見了（被刪或註冊沒寫完）：重新送出申請，一樣是待開通 */
    async reapply({name} = {}) {
      name = checkName(name);
      const user = auth.currentUser;
      if (!user || current?.uid !== user.uid || current.status !== 'missing') deny();
      const r = ref('members', user.uid);
      await commitLocal(() => fsM.setDoc(r, newMember(user, name, Date.now())), r);
    },

    async login(email, password) {
      let user;
      try { ({user} = await authM.signInWithEmailAndPassword(auth, cleanEmail(email), String(password ?? ''))); }
      catch (error) { throw toChinese(error); }
      return until(m => m?.uid === user.uid);
    },

    async logout() {
      const synced = await waitSynced();
      try { await authM.signOut(auth); } catch (error) { throw toChinese(error); }
      if (synced) await clearCache();
      else if (db) tell(UNSENT_KEPT); // 還有沒送出的資料就留著，下次這個人登入會自己送
    },

    async resetPassword(email) {
      email = cleanEmail(email);
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('Email 格式不對');
      try { await authM.sendPasswordResetEmail(auth, email); }
      catch (error) { throw toChinese(error); }
    },

    // ----- 記帳 -----

    async getMonth(uid, ym) {
      requireRead(uid);
      const snap = await (uid === current.uid ? readOwn : adminDoc)(monthRef(uid, ym));
      return sortEntries(Object.values(snap.exists() ? snap.data().entries ?? {} : {}));
    },

    async putEntry(uid, entry) {
      const clean = pickEntry(entry);
      requireWrite(uid);
      const r = monthRef(uid, clean.date.slice(0, 7));
      await setFields(r, {entries: {[clean.id]: clean}, touched: clean.id}, [new fsM.FieldPath('entries', clean.id), 'touched']);
    },

    /** 換到別的月份：新增和刪除放在同一批，一起成功或一起失敗 */
    async moveEntry(uid, oldDate, entry) {
      const clean = pickEntry(entry);
      if (!DAY.test(String(oldDate ?? ''))) throw new Error('紀錄缺少編號或日期格式不對');
      if (oldDate.slice(0, 7) === clean.date.slice(0, 7)) return store.putEntry(uid, clean);
      requireWrite(uid);
      const to = monthRef(uid, clean.date.slice(0, 7)), from = monthRef(uid, oldDate.slice(0, 7));
      await commitLocal(() => {
        const batch = fsM.writeBatch(fdb());
        batch.set(to, {entries: {[clean.id]: clean}, touched: clean.id},
          {mergeFields: [new fsM.FieldPath('entries', clean.id), 'touched']});
        batch.set(from, {entries: {[clean.id]: fsM.deleteField()}, touched: clean.id},
          {mergeFields: [new fsM.FieldPath('entries', clean.id), 'touched']});
        return batch.commit();
      }, to);
    },

    async deleteEntry(uid, date, id) {
      if (!ENTRY_ID.test(String(id ?? '')) || !DAY.test(String(date ?? ''))) throw new Error('紀錄缺少編號或日期格式不對');
      requireWrite(uid);
      await setFields(monthRef(uid, date.slice(0, 7)), {entries: {[id]: fsM.deleteField()}, touched: id},
        [new fsM.FieldPath('entries', id), 'touched']);
    },

    // ----- 財務健檢 -----

    async getFinance(uid) {
      requireRead(uid);
      const mine = uid === current.uid;
      const snap = await (mine ? readOwn : adminDoc)(financeRef(uid));
      // 離線、這台裝置也沒看過：不知道雲端有什麼。給空白的健檢讓「本月」能顯示，
      // 標上 offline，健檢畫面據此要求先連網路；基準維持「不知道」，saveFinance 會拒絕
      if (snap === NOTHING) {
        if (mine && financeBase?.uid !== uid) financeBase = null;
        return {...readFinance({}), offline: true};
      }
      const data = snap.exists() ? snap.data() : {};
      if (mine) financeBase = {uid, data: structuredClone(data)};
      return readFinance(data);
    },

    async saveFinance(uid, partial) {
      requireWrite(uid);
      if (financeBase?.uid !== uid) throw new Error(FIRST_TIME_ONLINE);
      const {changes, next} = financeChanges(financeBase.data, partial);
      if (!changes.length) return;
      const data = {}, fields = [];
      for (const [path, value] of changes) {
        let node = data;
        for (const key of path.slice(0, -1)) node = node[key] ??= {};
        node[path.at(-1)] = value === DELETE ? fsM.deleteField() : value;
        fields.push(new fsM.FieldPath(...path));
      }
      await setFields(financeRef(uid), data, fields);
      financeBase = {uid, data: next};
    },

    // ----- 城市 -----

    async getMaterialDays(uid) {
      requireRead(uid);
      const snap = await (uid === current.uid ? readOwn : adminDoc)(cityRef(uid));
      const days = snap.exists() ? snap.data().days : [];
      return Array.isArray(days) ? days : [];
    },

    async addMaterialDay(uid, date) {
      if (!DAY.test(String(date ?? ''))) throw new Error('日期格式不對');
      requireWrite(uid);
      const r = cityRef(uid);
      await commitLocal(() => fsM.setDoc(r, {days: fsM.arrayUnion(date), last: date}, {merge: true}), r);
    },

    async touchUsage(uid, {open, entry} = {}) {
      requireSelf(uid);
      const now = Date.now(), today = taipeiDate(now);
      const r = ref('usage', uid);
      await commitLocal(() => fsM.setDoc(r, {days: fsM.arrayUnion(today), day: today,
        opens: fsM.increment(open ? 1 : 0), entries: fsM.increment(entry ? 1 : 0), lastAt: now}, {merge: true}), r);
    },

    // ----- 管理員 -----

    async listMembers() {
      requireAdmin();
      const [members, roles] = await Promise.all([adminDocs(col('members')), adminDocs(col('roles'))]);
      const admins = new Set(roles.docs.filter(d => d.data().admin === true).map(d => d.id));
      return members.docs.filter(d => !admins.has(d.id))
        .map(d => ({...d.data(), uid: d.id}))
        .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    },

    async setMember(uid, {status, number} = {}) {
      requireAdmin();
      const change = {};
      if (status !== undefined) {
        if (!STATUSES.includes(status)) throw new Error('狀態不對');
        change.status = status;
      }
      if (number !== undefined) {
        if (number !== null && !/^\d{3,6}$/.test(String(number))) throw new Error('編號只能填數字（最多 6 碼）');
        change.number = number;
      }
      const r = ref('members', uid);
      if (!(await adminDoc(r)).exists()) throw new Error('找不到這位會員');
      if (!Object.keys(change).length) return;
      await commitLocal(() => fsM.updateDoc(r, change), r);
    },

    async getUsage(uid) {
      requireAdmin();
      const snap = await adminDoc(ref('usage', uid));
      const u = snap.exists() ? snap.data() : {};
      return {days: Array.isArray(u.days) ? u.days : [], opens: u.opens ?? 0, entries: u.entries ?? 0, lastAt: u.lastAt ?? 0};
    },

    async listMonths(uid) {
      requireAdmin();
      const snaps = await adminDocs(col('users', uid, 'months'));
      return Object.fromEntries(snaps.docs
        .map(d => [d.id, sortEntries(Object.values(d.data().entries ?? {}))])
        .filter(([, entries]) => entries.length));
    },

    // 登入帳號（Authentication）網站刪不到，要到 Firebase 主控台刪。這個動作要等伺服器確認才算完成。
    async deleteClientData(uid) {
      requireAdmin();
      const role = await adminDoc(ref('roles', uid));
      if (role.exists() && role.data().admin === true) throw new Error('不能刪除管理員');
      let months;
      try { months = await fsM.getDocsFromServer(col('users', uid, 'months')); }
      catch (error) { throw isOffline(error) ? new Error('要連上網路才能刪除') : toChinese(error); }
      // 會員資料放最後：前面失敗的話，名單上還看得到這個人，可以再刪一次
      const refs = [...months.docs.map(d => d.ref), financeRef(uid), cityRef(uid), ref('usage', uid), ref('members', uid)];
      for (let i = 0; i < refs.length; i += 400) {
        const batch = fsM.writeBatch(fdb());
        refs.slice(i, i + 400).forEach(r => batch.delete(r));
        const done = batch.commit().then(() => true, error => { throw toChinese(error); });
        if (!await Promise.race([done, sleep(20000).then(() => false)])) {
          throw new Error('網路太慢，還沒確認刪掉，請稍後重新整理看看');
        }
      }
    },

    async getBackupAt() {
      requireAdmin();
      const snap = await adminDoc(ref('meta', 'backup'));
      return snap.exists() ? snap.data().at ?? null : null;
    },

    async setBackupAt(ms) {
      requireAdmin();
      const r = ref('meta', 'backup');
      await commitLocal(() => fsM.setDoc(r, {at: ms}), r);
    },
  };
  return store;
}

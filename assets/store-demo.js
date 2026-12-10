// 示範模式：整包資料存在一個 storage 鍵裡（storage 可注入，測試用記憶體版）。
// 每個動作都重新讀、改完整包寫回，中間不 await，兩個分頁才不會互相蓋掉。
// 這裡的權限檢查只是模擬正式模式的安全規則，不是真的保護。

import {emptyFinance} from './calc.js';
import {taipeiDate} from './city.js';

const KEY = 'baby-ledger-demo-v1';
const ADMIN_EMAIL = 'admin@demo';
const STATUSES = ['pending', 'approved', 'disabled'];

const emptyUsage = () => ({days: [], opens: 0, entries: 0, lastAt: 0});
const fresh = () => ({session: null, accounts: {}, members: {}, months: {}, finance: {}, city: {}, usage: {}, backupAt: null});
const cleanEmail = email => String(email ?? '').trim().toLowerCase();

async function hash(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('baby-ledger:' + text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function demoStore(storage) {
  const load = () => JSON.parse(storage.getItem(KEY)) || fresh();
  const save = db => {
    try { storage.setItem(KEY, JSON.stringify(db)); }
    catch { throw new Error('瀏覽器無法儲存（可能是無痕模式或空間滿了）'); }
  };

  const isAdminUid = (db, uid) => db.members[uid]?.email === ADMIN_EMAIL;
  const sessionMember = db => {
    const m = db.members[db.session];
    return m ? {...m, isAdmin: isAdminUid(db, m.uid)} : null;
  };

  const deny = (message = '沒有權限') => { throw new Error(message); };
  const requireAdmin = db => { if (!sessionMember(db)?.isAdmin) deny(); };
  const requireSelf = (db, uid) => { if (!sessionMember(db) || db.session !== uid) deny(); };
  const requireRead = (db, uid) => { if (!sessionMember(db)?.isAdmin) requireSelf(db, uid); };
  const requireWrite = (db, uid) => {
    requireSelf(db, uid);
    const {status} = db.members[uid];
    if (status !== 'approved') deny(status === 'disabled' ? '帳號已停用' : '帳號還沒開通');
  };

  // 身分有變才通知，畫面不會因為存一筆帳就整個重畫
  const listeners = new Set();
  const notify = listener => {
    const member = sessionMember(load()), snapshot = JSON.stringify(member);
    if (snapshot === listener.last) return;
    listener.last = snapshot;
    listener.fn(member);
  };
  const emit = () => listeners.forEach(notify);
  globalThis.addEventListener?.('storage', e => { if (e.key === KEY) emit(); });

  const read = (uid, pick) => { const db = load(); requireRead(db, uid); return pick(db); };
  const write = (uid, change) => { const db = load(); requireWrite(db, uid); change(db); save(db); };
  const admin = pick => { const db = load(); requireAdmin(db); return pick(db); };

  return {
    mode: 'demo',

    onAuth(fn) {
      const listener = {fn, last: undefined};
      listeners.add(listener);
      queueMicrotask(() => { if (listeners.has(listener)) notify(listener); });
      return () => listeners.delete(listener);
    },

    // 示範模式的寫入是同步存進瀏覽器，不會事後才被拒絕
    onWriteError() { return () => {}; },

    async register({name, email, password}) {
      name = String(name ?? '').trim();
      email = cleanEmail(email);
      if (!name) throw new Error('請填寫姓名');
      if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('Email 格式不對');
      if (String(password ?? '').length < 6) throw new Error('密碼至少 6 個字');
      const pw = await hash(password);

      const db = load();
      if (db.accounts[email]) throw new Error('這個 Email 已經註冊過了');
      const uid = crypto.randomUUID(), now = Date.now();
      db.accounts[email] = {uid, pw};
      db.members[uid] = {uid, name, email, status: email === ADMIN_EMAIL ? 'approved' : 'pending',
        number: null, createdAt: now, consentAt: now};
      db.session = uid;
      save(db); emit();
      return sessionMember(db);
    },

    async login(email, password) {
      const pw = await hash(password);
      const db = load();
      const account = db.accounts[cleanEmail(email)];
      if (!account || account.pw !== pw) throw new Error('Email 或密碼不對');
      db.session = account.uid;
      save(db); emit();
      return sessionMember(db);
    },

    async logout() {
      const db = load();
      db.session = null;
      save(db); emit();
    },

    // 示範模式不會有「有登入、沒會員資料」的情況（刪資料時登入帳號一起刪）
    async reapply() { deny(); },

    async resetPassword() {
      throw new Error('示範模式不會寄信，正式版才會寄重設密碼信');
    },

    async getMonth(uid, ym) {
      return read(uid, db => Object.values(db.months[uid]?.[ym] ?? {})
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt));
    },

    async putEntry(uid, entry) {
      if (!entry?.id || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) throw new Error('紀錄缺少編號或日期格式不對');
      write(uid, db => {
        const months = db.months[uid] ??= {};
        (months[entry.date.slice(0, 7)] ??= {})[entry.id] = entry;
      });
    },

    async moveEntry(uid, oldDate, entry) {
      if (!entry?.id || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !/^\d{4}-\d{2}-\d{2}$/.test(oldDate ?? '')) {
        throw new Error('紀錄缺少編號或日期格式不對');
      }
      write(uid, db => { // 同一次存檔：一起成功或一起失敗
        const months = db.months[uid] ??= {};
        delete months[oldDate.slice(0, 7)]?.[entry.id];
        (months[entry.date.slice(0, 7)] ??= {})[entry.id] = entry;
      });
    },

    async deleteEntry(uid, date, id) {
      write(uid, db => { delete db.months[uid]?.[date.slice(0, 7)]?.[id]; });
    },

    async getFinance(uid) {
      return read(uid, db => ({...emptyFinance(), ...db.finance[uid]}));
    },

    async saveFinance(uid, partial) {
      write(uid, db => { db.finance[uid] = {...db.finance[uid], ...partial}; });
    },

    async getMaterialDays(uid) {
      return read(uid, db => db.city[uid] ?? []);
    },

    async addMaterialDay(uid, date) {
      write(uid, db => {
        const days = db.city[uid] ??= [];
        if (!days.includes(date)) days.push(date);
      });
    },

    async touchUsage(uid, {open, entry} = {}) {
      const db = load();
      requireSelf(db, uid);
      const usage = db.usage[uid] ??= emptyUsage();
      const now = Date.now(), today = taipeiDate(now);
      if (!usage.days.includes(today)) usage.days.push(today);
      if (open) usage.opens += 1;
      if (entry) usage.entries += 1;
      usage.lastAt = now;
      save(db);
    },

    async listMembers() {
      return admin(db => Object.values(db.members).filter(m => !isAdminUid(db, m.uid))
        .sort((a, b) => a.createdAt - b.createdAt));
    },

    async setMember(uid, {status, number} = {}) {
      admin(db => {
        const member = db.members[uid];
        if (!member) throw new Error('找不到這位會員');
        if (status !== undefined) {
          if (!STATUSES.includes(status)) throw new Error('狀態不對');
          member.status = status;
        }
        if (number !== undefined) member.number = number;
        save(db);
      });
      emit();
    },

    async getUsage(uid) {
      return admin(db => db.usage[uid] ?? emptyUsage());
    },

    async listMonths(uid) {
      return admin(db => Object.fromEntries(Object.entries(db.months[uid] ?? {})
        .map(([ym, entries]) => [ym, Object.values(entries)])
        .filter(([, entries]) => entries.length)));
    },

    // 正式模式的登入帳號要到 Firebase 主控台刪；示範模式一起清掉
    async deleteClientData(uid) {
      admin(db => {
        if (isAdminUid(db, uid)) throw new Error('不能刪除管理員');
        const email = db.members[uid]?.email;
        if (email) delete db.accounts[email];
        for (const table of ['members', 'months', 'finance', 'city', 'usage']) delete db[table][uid];
        save(db);
      });
    },

    async getBackupAt() {
      return admin(db => db.backupAt);
    },

    async setBackupAt(ms) {
      admin(db => { db.backupAt = ms; save(db); });
    },
  };
}

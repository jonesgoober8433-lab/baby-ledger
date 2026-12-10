// 資料層入口：畫面只呼叫這裡回傳的 Store，不用管資料放哪。
//   config.firebase 為 null → 示範模式（store-demo.js，資料存在瀏覽器）
//   有填 Firebase 設定       → 正式模式（store-firebase.js）
//   本機網址加 ?demo=1       → 示範模式（見 wantsDemo）
//
// Store（除了 onAuth，全部回傳 Promise）
//   mode: 'demo' | 'firebase'
//   onAuth(fn(member|null)) → 取消訂閱函式。member 是 Member 加上 isAdmin
//     正式模式的 member.status 另外可能是 'missing'（有登入帳號、沒有會員資料，可用 reapply 重新申請）
//     或 'offline'（連不上、這台裝置也沒有暫存，連上後會自動再通知）、'denied'（讀會員資料被規則擋）
//   onWriteError(fn(中文訊息)) → 取消訂閱函式。正式模式寫入先存本機就算成功，之後伺服器拒絕才會通知
//   register({name,email,password}), reapply({name}), login(email,password), logout(), resetPassword(email)
//   getMonth(uid,ym), putEntry(uid,entry), moveEntry(uid,oldDate,entry), deleteEntry(uid,date,id)
//     putEntry 以 entry.date 決定月份。修改時把日期換到別的月份用 moveEntry（刪舊＋寫新，一起成功或一起失敗）
//   getFinance(uid), saveFinance(uid,partial)   // partial 只換掉有給的最上層欄位
//     （正式模式更細：只寫這台裝置有改到的那幾項，見 store-firebase.js 的 financeChanges）
//   getMaterialDays(uid), addMaterialDay(uid,date)
//   touchUsage(uid,{open,entry})
//   管理員：listMembers(), setMember(uid,{status,number}), getUsage(uid), listMonths(uid),
//          deleteClientData(uid), getBackupAt(), setBackupAt(ms)
//
// 權限：本人只能讀寫自己的資料，寫入要 status 為 approved（touchUsage 不限）；
//       管理員可以讀全部、不能改客戶的帳。正式模式由 firestore.rules 把關。
// 錯誤：丟出的 Error.message 一律是可以直接顯示的中文。

import {demoStore} from './store-demo.js';

const DEMO_KEY = 'ledger-demo';
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/**
 * 本機試玩：只有在 localhost／127.0.0.1，網址加 ?demo=1 會記住改用示範模式（假資料），?demo=0 取消。
 * 放到正式網址上一律不理會，客戶不會誤入示範模式。
 */
export function wantsDemo(location, storage) {
  if (!location || !LOCAL_HOSTS.includes(location.hostname)) return false;
  const flag = new URLSearchParams(location.search).get('demo');
  try {
    if (flag === '1') storage?.setItem(DEMO_KEY, '1');
    if (flag === '0') storage?.removeItem(DEMO_KEY);
    return storage?.getItem(DEMO_KEY) === '1';
  } catch { return flag === '1'; }
}

export async function createStore(config) {
  if (config.firebase && !wantsDemo(globalThis.location, globalThis.localStorage)) {
    const {firebaseStore} = await import('./store-firebase.js');
    return firebaseStore(config);
  }
  return demoStore(globalThis.localStorage);
}

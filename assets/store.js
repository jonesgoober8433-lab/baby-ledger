// 資料層入口：畫面只呼叫這裡回傳的 Store，不用管資料放哪。
//   config.firebase 為 null → 示範模式（store-demo.js，資料存在瀏覽器）
//   有填 Firebase 設定       → 正式模式（store-firebase.js）
//
// Store（除了 onAuth，全部回傳 Promise）
//   mode: 'demo' | 'firebase'
//   onAuth(fn(member|null)) → 取消訂閱函式。member 是 Member 加上 isAdmin
//   register({name,email,password}), login(email,password), logout(), resetPassword(email)
//   getMonth(uid,ym), putEntry(uid,entry), deleteEntry(uid,date,id)
//     putEntry 以 entry.date 決定月份。修改時把日期換到別的月份，要先 deleteEntry(舊日期) 再 putEntry
//   getFinance(uid), saveFinance(uid,partial)   // partial 只換掉有給的最上層欄位
//   getMaterialDays(uid), addMaterialDay(uid,date)
//   touchUsage(uid,{open,entry})
//   管理員：listMembers(), setMember(uid,{status,number}), getUsage(uid), listMonths(uid),
//          deleteClientData(uid), getBackupAt(), setBackupAt(ms)
//
// 權限：本人只能讀寫自己的資料，寫入要 status 為 approved（touchUsage 不限）；
//       管理員可以讀全部、不能改客戶的帳。

import {demoStore} from './store-demo.js';

export async function createStore(config) {
  if (config.firebase) {
    const {firebaseStore} = await import('./store-firebase.js');
    return firebaseStore(config);
  }
  return demoStore(globalThis.localStorage);
}

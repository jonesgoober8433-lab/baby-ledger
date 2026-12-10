// 後台備份：把客戶資料組成 JSON（完整版）與 CSV（明細）。不碰 DOM，node 可測。
// 匯出檔只認編號：會員資料一律挑欄位放進去，姓名與 Email 不會跟著出去。
import {csvCell} from './format.js';
import {taipeiDate} from './city.js';

// 2026-12-10 Notion「人脈管理」最大編號。之後 Notion 會再加人，這個數字只能當「至少」，
// 所以後台只顯示下限提醒，不提供一鍵帶入（帶入會撞到 Notion 已經用掉的號碼）。
const NOTION_MAX = 455;
const DAY_MS = 24 * 60 * 60 * 1000;
const HEADER = ['編號', '日期', '收支', '金額', '類別', '類型', '備註', '付款方式'];
const isNumber = text => /^\d{1,6}$/.test(text ?? '');

/** 下一個編號的下限（實際要以 Notion 的最大編號為準） */
export function nextNumber(members, notionMax = NOTION_MAX) {
  const used = members.map(m => m.number).filter(isNumber).map(Number);
  return String(Math.max(notionMax, ...used) + 1).padStart(3, '0');
}

/** 後台編號欄下面的提醒文字 */
export const numberHint = members => `新號碼至少 ${nextNumber(members)}，請先到 Notion 確認最大編號`;

/** 後台輸入的編號 → 三碼字串；空白回 null；不是數字丟錯 */
export function parseNumber(input) {
  const text = String(input ?? '').normalize('NFKC').trim();
  if (!text) return null;
  if (!isNumber(text)) throw new Error('編號只能填數字（最多 6 碼）');
  return String(Number(text)).padStart(3, '0'); // 0012 和 012 是同一號
}

/** 匯出檔與後台上認人的標籤；沒編號的用 uid 前幾碼分開 */
export const exportLabel = member =>
  isNumber(member.number) ? member.number : `新用戶-${member.uid.slice(0, 6)}`;

/** 距上次備份幾天；沒備份過回 null */
export const backupDays = (backupAt, now = Date.now()) =>
  backupAt ? Math.floor((now - backupAt) / DAY_MS) : null;

/** 舊到新；缺欄位的紀錄也排得動，不讓整個備份失敗 */
export const byTime = (a, b) => String(a.date ?? '').localeCompare(String(b.date ?? ''))
  || (a.createdAt || 0) - (b.createdAt || 0);

async function clientData(store, member) {
  const {uid, status, createdAt, consentAt} = member;
  const [months, finance, materialDays, usage] = await Promise.all([
    store.listMonths(uid), store.getFinance(uid), store.getMaterialDays(uid), store.getUsage(uid)]);
  return {number: exportLabel(member), status, createdAt, consentAt, months, finance, materialDays, usage};
}

const csvRows = ({number, months}) => Object.values(months).flat().sort(byTime).map(e =>
  [number, e.date, e.kind === 'income' ? '收入' : '支出', e.amount, e.category, e.type, e.note, e.method]);

/** 任何一位讀不到就整個失敗，不給半套備份 */
export async function buildBackup(store, uids) {
  const members = new Map((await store.listMembers()).map(m => [m.uid, m]));
  const data = await Promise.all(uids.map(uid => {
    const member = members.get(uid);
    if (!member) throw new Error('找不到這位會員');
    return clientData(store, member);
  }));
  const rows = [HEADER.join(','), ...data.flatMap(csvRows).map(row => row.map(csvCell).join(','))];
  return {
    json: JSON.stringify({app: 'baby-ledger', version: 1, exportedOn: taipeiDate(Date.now()), members: data}, null, 2),
    csv: '﻿' + rows.join('\r\n') + '\r\n', // BOM：Excel 才不會把中文打成亂碼
  };
}

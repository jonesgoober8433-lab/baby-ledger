/** 金額顯示：四捨五入到整數＋千分位 */
export const money = n => (Math.round(n) || 0).toLocaleString('en-US');

/** CSV 欄位：一律加引號；文字若以公式字元開頭，前面補 ' 避免試算表執行 */
export function csvCell(s) {
  let text = String(s ?? '');
  if (typeof s === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

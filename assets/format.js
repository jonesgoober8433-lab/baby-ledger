/** 金額顯示：四捨五入到整數＋千分位 */
export const money = n => (Math.round(n) || 0).toLocaleString('en-US');

/** CSV 欄位：一律加引號；除了數字，開頭（略過空白）像公式的都補 ' 避免試算表執行 */
export function csvCell(s) {
  let text = String(s ?? '');
  if (typeof s !== 'number' && /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}

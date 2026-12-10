// 建材與城市：純遊戲進度邏輯，不碰 DOM、不碰儲存。

export const PARTS = ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪'];
export const STYLES = ['紅瓦屋','小木屋','咖啡屋'];

const PARTS_PER_HOUSE = PARTS.length;   // 每棟 7 個建材
const FIRST_VILLAGE_HOUSES = 24;        // 第 1 村 24 棟
const LATER_VILLAGE_HOUSES = 36;        // 之後每村 36 棟
const SPECIAL_EVERY = 4;                // 每 4 棟完成一個特殊建築
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000; // 台北為 UTC+8，無夏令時間

// 毫秒時間戳 → 台北日期 'YYYY-MM-DD'
export function taipeiDate(ms) {
  return new Date(ms + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

// 今天還沒得過獎勵才加入；回傳新陣列，不修改輸入
export function award(days, today) {
  if (days.includes(today)) return {days: [...days], awarded: false};
  return {days: [...days, today], awarded: true};
}

function villageSizeOf(village) {
  return village === 1 ? FIRST_VILLAGE_HOUSES : LATER_VILLAGE_HOUSES;
}

// count = 目前累積的建材總數（每棟 7 個）
export function cityState(count) {
  let village = 1;
  let remaining = count;
  let housesBefore = 0; // 已完成村落的總棟數
  for (;;) {
    const villageParts = villageSizeOf(village) * PARTS_PER_HOUSE;
    if (remaining < villageParts) break;
    remaining -= villageParts;
    housesBefore += villageSizeOf(village);
    village += 1;
  }
  const housesDone = Math.floor(remaining / PARTS_PER_HOUSE);
  const partsDone = remaining % PARTS_PER_HOUSE;
  return {
    village,
    villageSize: villageSizeOf(village),
    housesDone,
    partsDone,
    nextPart: PARTS[partsDone],
    specials: Math.floor((housesBefore + housesDone) / SPECIAL_EVERY),
  };
}

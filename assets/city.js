// 建材與城市：純遊戲進度邏輯，不碰 DOM、不碰儲存。

export const PARTS = ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪'];

/** 三種村莊風格，依村子順序輪流（第 4 村起重新輪）。house＝那一村屋子的叫法 */
export const VILLAGES = [
  {key: 'hui', name: '徽派山村', house: '白牆黑瓦屋'},
  {key: 'jn', name: '江南水鄉', house: '水鄉木樓'},
  {key: 'sk', name: '雪山櫻花村', house: '雪頂小屋'},
];

const PARTS_PER_HOUSE = PARTS.length;   // 每棟 7 個建材
const FIRST_VILLAGE_HOUSES = 24;        // 第 1 村 24 棟
const LATER_VILLAGE_HOUSES = 36;        // 之後每村 36 棟
const SPECIAL_EVERY = 4;                // 每 4 棟完成一個特殊建築
const MAIN_VILLAGES = VILLAGES.length;  // 總覽先以 3 座村莊為目標
export const MAIN_HOUSES = FIRST_VILLAGE_HOUSES + LATER_VILLAGE_HOUSES * (MAIN_VILLAGES - 1); // 96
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

export const villageSizeOf = village => village === 1 ? FIRST_VILLAGE_HOUSES : LATER_VILLAGE_HOUSES;
export const villageLook = village => VILLAGES[(village - 1) % VILLAGES.length];
export const villageTitle = village => `第 ${village} 村・${villageLook(village).name}`;

/** 第 village 村之前所有村子的總棟數 */
export const housesBefore = village =>
  village <= 1 ? 0 : FIRST_VILLAGE_HOUSES + LATER_VILLAGE_HOUSES * (village - 2);

// count = 目前累積的建材總數（每棟 7 個）
export function cityState(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const first = FIRST_VILLAGE_HOUSES * PARTS_PER_HOUSE;
  const later = LATER_VILLAGE_HOUSES * PARTS_PER_HOUSE;
  // 直接算，不用一村一村跑，蓋再久也一樣快
  const village = n < first ? 1 : 2 + Math.floor((n - first) / later);
  const remaining = n < first ? n : (n - first) % later;
  const housesDone = Math.floor(remaining / PARTS_PER_HOUSE);
  const partsDone = remaining % PARTS_PER_HOUSE;
  return {
    village,
    villageSize: villageSizeOf(village),
    housesDone,
    partsDone,
    nextPart: PARTS[partsDone],
    specials: Math.floor((housesBefore(village) + housesDone) / SPECIAL_EVERY),
  };
}

/**
 * 總覽：前三村以 96 間、3 村為目標；三村都蓋完後，目標跟著新浮島往上加（照實際）。
 * done＝完工總棟數，goal＝到目前這座島為止的總棟數，locked＝還在霧裡的村子數
 */
export function overview(count) {
  const {village, housesDone} = cityState(count);
  const done = housesBefore(village) + housesDone;
  if (village <= MAIN_VILLAGES) return {done, goal: MAIN_HOUSES, village, villages: MAIN_VILLAGES, locked: MAIN_VILLAGES - village};
  return {done, goal: housesBefore(village + 1), village, villages: village, locked: 0};
}

/** 每座浮島的狀態：'done' 完工、'now' 施工中、'locked' 還在霧裡（前三村一開始就看得到） */
export function islands(count) {
  const state = cityState(count);
  const total = Math.max(MAIN_VILLAGES, state.village);
  return Array.from({length: total}, (_, i) => {
    const village = i + 1, size = villageSizeOf(village);
    const status = village < state.village ? 'done' : village === state.village ? 'now' : 'locked';
    return {
      village, size, status, ...villageLook(village),
      housesDone: status === 'done' ? size : status === 'now' ? state.housesDone : 0,
      partsDone: status === 'now' ? state.partsDone : 0,
    };
  });
}

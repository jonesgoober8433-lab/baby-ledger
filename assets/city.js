// 建材與城市：純遊戲進度邏輯，不碰 DOM、不碰儲存。

export const PARTS = ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪'];

/**
 * 三種村莊風格，依村子順序輪流（第 4 村起重新輪）。
 * names：每一間屋子的名字（店鋪／身分，都是一般名稱、不是真實商號），依屋子序號固定。
 * 每村用 13 個，同一風格再輪到時接著往下用。
 */
export const VILLAGES = [
  {key: 'hui', name: '徽派山村', names: [
    '茶行', '書院', '染坊', '米鋪', '竹編店', '墨坊', '宣紙坊', '豆腐坊', '醬園', '油坊', '木雕坊', '藥舖',
    '私塾', '祠堂', '糕點舖', '酒坊', '鐵匠舖', '裁縫舖', '陶器舖', '燈籠舖', '繡坊', '香舖', '筆莊', '客棧',
    '硯台舖', '茶園小舍', '石雕坊', '牌坊亭', '戲樓', '米酒坊', '糖坊', '草鞋舖', '剪紙舖', '雜貨舖', '茶點舖', '驛館']},
  {key: 'jn', name: '江南水鄉', names: [
    '酒樓', '船屋', '絲綢莊', '糕餅鋪', '戲台', '茶館', '繡莊', '扇子舖', '紙傘舖', '書畫舖', '草藥行', '麵館',
    '湯圓舖', '醬菜坊', '漁家', '米行', '布莊', '銀樓', '說書館', '琴坊', '竹器舖', '花舖', '藕粉舖', '粽子舖',
    '醋坊', '蠶房', '織坊', '胭脂舖', '燒餅舖', '蓮子舖', '香燭舖', '評彈館', '驛站', '餛飩舖', '梳篦舖', '渡口茶亭']},
  {key: 'sk', name: '雪山櫻花村', names: [
    '溫泉旅館', '拉麵屋', '神社', '烘焙坊', '滑雪小屋', '甜點屋', '咖哩屋', '木屋民宿', '和菓子屋', '烏龍麵屋', '雪具店', '手作工房',
    '玩具店', '花店', '郵便局', '書店', '咖啡館', '熱可可屋', '陶藝屋', '天文台', '圍巾店', '蜂蜜屋', '果醬屋', '相館',
    '壽司屋', '燒烤屋', '茶屋', '鐘樓', '雪橇屋', '鯛魚燒屋', '蠟燭屋', '音樂盒屋', '毛線屋', '火鍋屋', '溜冰小屋', '山莊食堂']},
];

const PARTS_PER_HOUSE = PARTS.length;   // 每棟 7 個建材
// 固定一村 13 間：一天最多一個建材、一間 7 個，13 間＝91 天，剛好三個月
export const HOUSES_PER_VILLAGE = 13;
const MAIN_VILLAGES = VILLAGES.length;  // 總覽先以 3 座村莊為目標
export const MAIN_HOUSES = HOUSES_PER_VILLAGE * MAIN_VILLAGES; // 39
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

export const villageSizeOf = () => HOUSES_PER_VILLAGE;
export const villageLook = village => VILLAGES[(village - 1) % VILLAGES.length];
export const villageTitle = village => `第 ${village} 村・${villageLook(village).name}`;
/** 第 village 村第 i 間（從 0 起）的名字，固定不變 */
export const houseName = (village, i) => {
  const {names} = villageLook(village);
  // 同一種風格第二次輪到時，換下一批名字
  return names[(i + Math.floor((village - 1) / VILLAGES.length) * HOUSES_PER_VILLAGE) % names.length];
};

/** 一座島上的風景有幾樣 */
export const SCENE_SIZE = 8;
/** 這座島目前有幾樣風景：隨完工棟數平均解鎖，第 13 間蓋好拿到最後一樣 */
export const sceneCount = (village, housesDone) =>
  Math.min(SCENE_SIZE, Math.floor(housesDone * SCENE_SIZE / HOUSES_PER_VILLAGE));

/** 第 village 村之前所有村子的總棟數 */
export const housesBefore = village =>
  Math.max(0, village - 1) * HOUSES_PER_VILLAGE;

// count = 目前累積的建材總數（每棟 7 個）
export function cityState(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const perVillage = HOUSES_PER_VILLAGE * PARTS_PER_HOUSE;
  // 直接算，不用一村一村跑，蓋再久也一樣快
  const village = 1 + Math.floor(n / perVillage);
  const remaining = n % perVillage;
  const housesDone = Math.floor(remaining / PARTS_PER_HOUSE);
  const partsDone = remaining % PARTS_PER_HOUSE;
  return {
    village,
    villageSize: villageSizeOf(village),
    housesDone,
    partsDone,
    nextPart: PARTS[partsDone],
  };
}

/**
 * 總覽：前三村以 39 間、3 村為目標；三村都蓋完後，目標跟著新浮島往上加（照實際）。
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

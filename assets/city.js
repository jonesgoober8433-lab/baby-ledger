// 建材與城市：純遊戲進度邏輯，不碰 DOM、不碰儲存。

export const PARTS = ['地基','磚塊','木樑','窗戶','大門','屋頂','煙囪'];

/**
 * 12 個村莊、一季一村共三年份；第 13 村起重新輪。
 * names：每一間屋子的名字（店鋪／身分，都是一般名稱、不是真實商號），依屋子序號固定。
 * 每村用 13 個，同一風格再輪到時接著往下用。
 */
export const VILLAGES = [
  {key: 'hui', country: '中國', name: '徽派山村', names: [
    '茶行', '書院', '染坊', '米鋪', '竹編店', '墨坊', '宣紙坊', '豆腐坊', '醬園', '油坊', '木雕坊', '藥舖',
    '私塾', '祠堂', '糕點舖', '酒坊', '鐵匠舖', '裁縫舖', '陶器舖', '燈籠舖', '繡坊', '香舖', '筆莊', '客棧',
    '硯台舖', '茶園小舍', '石雕坊', '牌坊亭', '戲樓', '米酒坊', '糖坊', '草鞋舖', '剪紙舖', '雜貨舖', '茶點舖', '驛館']},
  {key: 'sk', country: '日本', name: '雪山櫻花村', names: [
    '溫泉旅館', '拉麵屋', '神社', '烘焙坊', '滑雪小屋', '甜點屋', '咖哩屋', '木屋民宿', '和菓子屋', '烏龍麵屋', '雪具店', '手作工房',
    '玩具店', '花店', '郵便局', '書店', '咖啡館', '熱可可屋', '陶藝屋', '天文台', '圍巾店', '蜂蜜屋', '果醬屋', '相館',
    '壽司屋', '燒烤屋', '茶屋', '鐘樓', '雪橇屋', '鯛魚燒屋', '蠟燭屋', '音樂盒屋', '毛線屋', '火鍋屋', '溜冰小屋', '山莊食堂']},
  {key: 'gr', country: '希臘', name: '愛琴海白屋', names: [
    '橄欖油坊', '漁夫屋', '藍頂教堂', '陶罐舖', '海鮮餐館', '蜂蜜舖', '乳酪坊', '葡萄酒窖', '織毯舖', '燈塔小屋', '麵包坊', '珊瑚舖', '船長之家']},
  {key: 'ma', country: '摩洛哥', name: '沙漠綠洲', names: [
    '香料舖', '地毯行', '薄荷茶館', '皮革坊', '銅燈舖', '椰棗舖', '陶土坊', '駱駝客棧', '染布坊', '銀飾舖', '烤餅爐', '水井屋', '市集帳房']},
  {key: 'nl', country: '荷蘭', name: '風車花田', names: [
    '起司舖', '鬱金香屋', '木鞋坊', '腳踏車行', '鬆餅屋', '青瓷坊', '運河旅店', '花市', '磨坊', '牛奶屋', '鐘錶舖', '巧克力屋', '船屋']},
  {key: 'no', country: '挪威', name: '極光漁村', names: [
    '鱈魚倉庫', '燻魚屋', '毛衣舖', '雪橇行', '燈塔管理所', '熱湯屋', '造船坊', '郵局', '漁網坊', '極光旅店', '麵包爐', '木雕坊', '海員俱樂部']},
  {key: 'th', country: '泰國', name: '水上金寺', names: [
    '芒果飯舖', '船麵攤', '蘭花坊', '絲綢舖', '按摩小館', '椰子糖坊', '香米行', '金箔坊', '紙傘舖', '水果船屋', '茶舖', '木雕坊', '鼓樓']},
  {key: 'fr', country: '法國', name: '薰衣草莊園', names: [
    '香水坊', '可頌麵包店', '葡萄酒莊', '乳酪舖', '畫室', '舊書店', '花店', '咖啡館', '香皂坊', '蜂蜜屋', '果醬舖', '鐘樓', '莊園主屋']},
  {key: 'jn', country: '中國', name: '江南水鄉', names: [
    '酒樓', '船屋', '絲綢莊', '糕餅鋪', '戲台', '茶館', '繡莊', '扇子舖', '紙傘舖', '書畫舖', '草藥行', '麵館',
    '湯圓舖', '醬菜坊', '漁家', '米行', '布莊', '銀樓', '說書館', '琴坊', '竹器舖', '花舖', '藕粉舖', '粽子舖',
    '醋坊', '蠶房', '織坊', '胭脂舖', '燒餅舖', '蓮子舖', '香燭舖', '評彈館', '驛站', '餛飩舖', '梳篦舖', '渡口茶亭']},
  {key: 'mx', country: '墨西哥', name: '彩色小鎮', names: [
    '玉米餅舖', '可可坊', '樂器行', '皮靴舖', '陶偶坊', '辣醬舖', '剪紙舖', '冰棒車行', '花環坊', '仙人掌園', '織帽舖', '舞廳', '小禮拜堂']},
  {key: 'kr', country: '韓國', name: '韓屋楓村', names: [
    '泡菜坊', '韓紙坊', '打糕舖', '茶房', '醬缸院', '韓服舖', '陶瓷坊', '書堂', '蔘藥舖', '年糕店', '扇子舖', '米酒舖', '鼓坊']},
  {key: 'ch', country: '瑞士', name: '阿爾卑斯', names: [
    '乳酪鍋屋', '巧克力坊', '鐘錶坊', '牧人小屋', '牛鈴舖', '登山驛站', '木琴坊', '麵包窯', '羊毛舖', '纜車站', '花窗旅館', '蜂蜜舖', '山頂餐廳']},
];

const PARTS_PER_HOUSE = PARTS.length;   // 每棟 7 個建材
// 固定一村 13 間：一天最多一個建材、一間 7 個，13 間＝91 天，剛好三個月
export const HOUSES_PER_VILLAGE = 13;
const MAIN_VILLAGES = VILLAGES.length;  // 總覽先以 3 座村莊為目標
export const MAIN_HOUSES = HOUSES_PER_VILLAGE * MAIN_VILLAGES; // 156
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

/** 總覽：以三年 12 村為目標；超過之後目標跟著新浮島往上加。year＝第幾年（一季一村） */
export function overview(count) {
  const {village, housesDone} = cityState(count);
  const done = housesBefore(village) + housesDone;
  const goal = village <= MAIN_VILLAGES ? MAIN_HOUSES : housesBefore(village + 1);
  return {done, goal, village, year: Math.ceil(village / 4)};
}

/** 每座浮島的狀態：'done' 完工、'now' 施工中、'locked' 還在霧裡（前三村一開始就看得到） */
export function islands(count) {
  const state = cityState(count);
  const total = state.village + 1; // 只露出下一村，不一次攤開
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

// 網站設定。這個程式庫是公開的，這裡不放任何金鑰以外的私密資料。
export default {
  // Firebase 網頁設定（本來就是公開的，擋人的是 firestore.rules）。改成 null＝示範模式。
  // 本機試玩假資料：http://localhost:8777/?demo=1（?demo=0 取消），正式網址上無效。
  firebase: {
    apiKey: 'AIzaSyCLkD3sCH92LA7S5k0lTg4IY35e-6R9tiw',
    authDomain: 'edward-talks-ledger.firebaseapp.com',
    projectId: 'edward-talks-ledger',
    storageBucket: 'edward-talks-ledger.firebasestorage.app',
    messagingSenderId: '1040730212094',
    appId: '1:1040730212094:web:1af614c8ec2917704e07af',
  },
  ig: 'https://www.instagram.com/boa19950303/',
  askText: '嗨 Edward，我想使用記帳工具，請幫我開通 🙌',
  appName: '寶寶記帳城',
};

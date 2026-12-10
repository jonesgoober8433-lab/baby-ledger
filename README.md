# 寶寶記帳城

客戶用手機記帳的小網站（PWA）。放在 GitHub Pages，不用安裝任何套件：

- 測試：`npm test`（只用 Node 內建的測試工具）
- 本機試用：在這個資料夾執行 `python3 -m http.server 8777`，打開 http://localhost:8777/
- 本機用假資料試玩：打開 http://localhost:8777/?demo=1 （會記住，之後都是示範模式；要回正式模式開 `?demo=0`）。
  只在 localhost／127.0.0.1 有效，放到正式網址上不理會這個參數。

## 兩種模式

```
config.js 的 firebase
   │
   ├─ null，或本機加 ?demo=1 ─▶ 示範模式：資料只存在這個瀏覽器，給你先試用
   │                              管理員帳號：註冊 admin@demo
   │
   └─ 填了設定（現在）────────▶ 正式模式：Firebase 專案 edward-talks-ledger
                          規則：firestore.rules（誰能讀、誰能寫）
                          實測：node tools/rules-check.mjs
```

正式模式的資料都放 Firebase（Google 的雲端），網站程式庫本身沒有任何客戶資料。

## 換成正式模式（要你自己在 Firebase 網站點）

目前進度（2026-12-10）：

| 步驟 | 狀態 |
|---|---|
| 1 建專案 | ✅ 已完成（專案 ID `edward-talks-ledger`） |
| 2 開啟 Email 登入 | ✅ 已完成 |
| 3 建資料庫（asia-east1、正式版模式） | ✅ 已完成 |
| 4 貼上安全規則 | ✅ 已發布 |
| 5 註冊網頁應用程式、設定貼進 config.js | ✅ 已完成 |
| 6 加授權網域 | ✅ 2026-12-10 |
| 7 把自己設成管理員 | ✅ 已完成（roles 已設定） |
| 8 實測安全規則 | ✅ `node tools/rules-check.mjs`：139 項 PASS、0 項 FAIL |
| 9 兩個瀏覽器實測（客戶＋後台） | ✅ 已完成 |

> 已上線：https://jonesgoober8433-lab.github.io/baby-ledger/

> 為什麼要你點：建專案要用你的 Google 帳號登入、同意條款，小Edward 不能代替你。
> 遇到畫面跟下面寫的不一樣，截圖給小Edward 看就好。

### 第 1 步：建專案（✅ 已完成）

1. 用電腦打開 https://console.firebase.google.com ，用你的 Google 帳號登入。
2. 按「建立專案」（或「新增專案」），專案名稱填 `edward-talks-ledger`，按「繼續」。
   - 如果名稱被用過，Firebase 會在後面自動加一串字，沒關係。
3. 問要不要開 Google Analytics：**關掉**，按「建立專案」，等它跑完按「繼續」。

### 第 2 步：開啟 Email 登入（✅ 已完成）

1. 左邊選單「建構」→「Authentication」→ 按「開始使用」。
2. 「登入方式」分頁 → 點「電子郵件/密碼」。
3. 第一個開關「電子郵件/密碼」打開（第二個「電子郵件連結」**不要**開）→「儲存」。

### 第 3 步：建資料庫（放台灣）（✅ 已完成）

1. 左邊選單「建構」→「Firestore Database」→ 按「建立資料庫」。
2. 如果問版本，選 **Standard（標準版）**。資料庫 ID 保留 `(default)`。
3. 位置選 **`asia-east1 (Taiwan)`**。⚠️ 位置之後不能改，請確認是 asia-east1。
4. 安全規則選「**以正式版模式啟動**」（先全部擋住），按「建立」。

### 第 4 步：貼上安全規則（✅ 已發布）

1. 在 Firestore Database 畫面上方點「規則」分頁。
2. 把編輯框裡原本的內容**全部刪掉**。
3. 打開這個資料夾的 `firestore.rules`，**全部複製**，貼進編輯框。
4. 按「發布」。出現紅字錯誤的話，截圖給小Edward。

### 第 5 步：註冊網頁應用程式、把設定貼進 config.js（✅ 已完成，config.js 已填好）

1. 左上角齒輪 ⚙️ →「專案設定」→「一般」分頁，往下捲到「你的應用程式」。
2. 點 `</>`（網頁）圖示。應用程式暱稱填 `edward-talks-ledger`；「Firebase Hosting」**不要勾**；按「註冊應用程式」。
3. 畫面會出現一段 `const firebaseConfig = { ... }`。把大括號裡的內容複製給小Edward，
   或自己把 `config.js` 的 `firebase: null,` 換成像這樣（值換成你畫面上的）：

   ```js
   firebase: {
     apiKey: '你的 apiKey',
     authDomain: 'edward-talks-ledger.firebaseapp.com',
     projectId: 'edward-talks-ledger',
     storageBucket: 'edward-talks-ledger.firebasestorage.app',
     messagingSenderId: '數字',
     appId: '1:數字:web:英數字',
   },
   ```

   > 這串設定本來就是公開的（每個打開網站的人都看得到），放 GitHub 沒關係；真正擋人的是第 4 步的安全規則。

4. 按「前往控制台」。

### 第 6 步：加授權網域（網站正式網址）（✅ 已完成）

1. 「Authentication」→「設定」分頁 →「授權網域」→「新增網域」。
2. 填 `jonesgoober8433-lab.github.io`，按「新增」。
   - `localhost` 預設就在清單裡，本機試用不用另外加。

### 第 7 步：把自己設成管理員（✅ 已完成）

1. 在本機打開 http://localhost:8777/?demo=0 （確定是正式模式），用你自己的 Email 註冊一個帳號。
   註冊完會停在「等候開通」，這是正常的。
2. 回 Firebase：「Authentication」→「使用者」分頁，找到你的 Email，複製那一列的「使用者 UID」。
3. 「Firestore Database」→「資料」分頁 →「開始集合」（或「＋ 新增集合」）：
   - 集合 ID：`roles` →「下一步」
   - 文件 ID：貼上剛剛的 UID
   - 欄位：名稱 `admin`、類型選 **boolean**、值選 **true**
   - 按「儲存」
4. 回網站重新整理。打開 http://localhost:8777/admin.html 應該進得了後台；前台也會自動變成「已開通」。

> 管理員只能在 Firebase 主控台這裡加。網站上任何人（包括你自己）都不能把誰設成管理員，這是故意的。

### 第 8 步：實測安全規則（✅ 139 項 PASS、0 項 FAIL；改規則後要再跑一次）

在這個資料夾的終端機執行：

```bash
node tools/rules-check.mjs
```

它會問你管理員的 Email 和密碼（密碼打字不會顯示），然後：

- 自動註冊兩個臨時測試帳號（`rules-a-…@example.com`、`rules-b-…@example.com`）
- 一項一項試：未登入全部擋、A 看不到 B、待開通寫不進、自己不能改 status／number、
  停用後寫不進、金額日期格式不對會被擋、管理員不能改客戶的帳……每項印 `PASS` 或 `FAIL`
- 測完把兩個測試帳號和它們的資料刪掉

最後一行要是 `0 項 FAIL` 才能上線。有 FAIL 就把整段輸出給小Edward。

## 正式模式的運作方式（給之後維護的人）

- 資料位置：`members/{uid}`、`roles/{uid}`、`usage/{uid}`、`users/{uid}/months/{YYYY-MM}`、
  `users/{uid}/data/finance`、`users/{uid}/data/city`、`meta/backup`。細節在 `assets/store-firebase.js` 開頭。
- 沒有網路（手機顯示離線）：記一筆、修改、刪除、今天零花費、健檢一律不能做，畫面顯示
  「目前沒有網路，請等待有網路的時候再進行」，送出鈕停用；網路回來馬上恢復，已打的字留著。瀏覽照常。示範模式一樣。
- 訊號很差但手機以為有網路時：寫入先存進手機本機就算成功，網路回來自己送出；如果之後被伺服器拒絕（例如帳號被停用），畫面會跳提示。
- 新裝置第一次用健檢要連上網路：還沒讀到雲端的健檢之前不能修改（不然會把沒改的欄位寫成 0、蓋掉雲端資料）。
- 密碼鎖：打開時要輸入；切到背景超過 1 分鐘再回來也要重新輸入（圖表視窗等會一起蓋住），解鎖後回到原本的畫面。
- 財務健檢跨裝置合併：只寫有改到的那一項（某筆固定支出、某個預算類別…），不會整塊蓋掉另一台手機的修改。
  同一項被兩台同時改時，後存的贏。
- 登出：沒有待送的資料就把這台裝置上的暫存清掉（共用電腦不留帳）；還有沒送出的就先留著，下次登入會自己送。
  清不掉（例如還開著別的分頁）或有資料留著時，畫面會跳一行提示。
- 後台（名單、看客戶、備份）只讀伺服器，離線時直接說「要連上網路才能讀名單／備份」，不會用暫存做出缺人缺月的備份。
- 刪除客戶資料：後台按鈕刪 Firestore 的資料；登入帳號要到「Authentication → 使用者」手動刪。
- Firebase 程式從 `www.gstatic.com/firebasejs/10.12.2/` 載入；要升級版本時，`assets/store-firebase.js` 的 `SDK_URL`
  和 `sw.js` 的 `SDK` 要一起改（`npm test` 會檢查兩邊一致）。

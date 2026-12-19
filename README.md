# 旅行手帳

靜態網頁，可直接放在 GitHub Pages。新增 Google 登入、個人行程雲端同步及匯率換算。未登入仍可離線規劃、匯入及匯出 JSON。

## 目前設定狀態

已連接 Firebase 專案 `travel-fa740`：Google 登入已啟用、GitHub Pages 網域已授權、Firestore 位於台灣 `asia-east1`，帳號私人存取規則已發布。已實測 Google 登入、示範行程上傳及另一分頁從雲端讀回。網站更新至 GitHub main 後，由 GitHub Pages 自動部署。

## 第一次設定 Google 登入（Firebase）

1. 前往 https://console.firebase.google.com/ ，使用你的 Google 帳號登入，按「建立專案」，例如 `my-travel-planner`。不需要為此功能啟用 Google Analytics。
2. 在專案首頁新增「網頁應用程式」（`</>` 圖示）。名稱可填「旅行手帳」，不必啟用 Firebase Hosting，網站繼續放 GitHub Pages。
3. 複製畫面上的 `firebaseConfig` 內 apiKey、authDomain、projectId、appId 四個值，填進專案的 `firebase-config.js`。這是公開的網站設定，可以放在 GitHub；不要放服務帳戶私鑰或 Google 帳號密碼。
4. 左側「Build → Authentication」按開始，進入登入方式，啟用 Google，選擇專案支援電子郵件並儲存。
5. Authentication → Settings → Authorized domains 新增 `titi881005-creator.github.io`，只填網域，不含 `https://` 或 `/my-travel-planner/`。本機測試時另外加入 `localhost`。
6. 左側「Build → Firestore Database」建立資料庫，選 Standard edition，位置選適合自己的區域，以正式模式建立。
7. Firestore Database → Rules，用本專案 `firestore.rules` 的完整內容取代，按發布。這會限制每個使用者只能讀寫自己的行程，不能使用開放給所有人的測試規則。
8. 將 `index.html`、`cloud.js`、`firebase-config.js`、`exchange.js` 一起更新到原 GitHub 儲存庫，等 GitHub Pages 部署完成後開網站。
9. 按「使用 Google 登入」。第一次登入時雲端行程為空，按「匯入未登入行程」把原瀏覽器的行程複製到帳號。原本的資料會保留。
10. 在另一個瀏覽器開網站，登入同一個 Google 帳號，確認看到相同行程。

官方說明：https://firebase.google.com/docs/auth/web/google-signin

## 同步行為

- 每個 Google 帳號擁有獨立的雲端文件與本機備份，登出回到原本未登入的行程；不會把上一個帳號的資料自動上傳給另一個帳號。
- 編輯後先備份在此瀏覽器，再用交易比對雲端版本並寫入；畫面會顯示同步成功或失敗。失敗可按「立即同步」重試。
- 兩個瀏覽器同時改動時會停止上傳，選擇「保留兩份」或「使用雲端版本」。「保留兩份」會將本機旅程加上「本機版本」名稱供整理。
- 解決衝突前會把本機資料另外保存在 `tripbook.account.<uid>.conflict-backup`，可在瀏覽器開發工具 Application → Local Storage 查看及複製成 JSON。
- 初次登入需連網讀取雲端；已在這個瀏覽器登入過的帳號可使用本機備份並稍後重試同步。未同步完成前不允許一般登出。
- 單一帳號的行程 JSON 上限約 800 KB，達到限制會提示匯出與整理。
- 本機備份包含個人行程，共用電腦請自行清除網站資料。Google 登入狀態會持續保留，直到登出或清除瀏覽器資料。

## 匯率

首頁與旅程導覽皆可開啟「匯率換算」。預設台幣轉越南盾，提供常用幣別、交換方向、每日匯率日期、更新及離線快取。更新失敗會明確提示快取日期。匯率不含銀行價差與手續費。

來源及 API 文件：https://github.com/fawazahmed0/exchange-api 。使用 jsDelivr，失敗時切換 Cloudflare 備援，不需要 API key。

## 本機預覽與檢查

在此資料夾執行 `npm start`，開啟 http://localhost:4173 。執行 `npm test` 檢查匯率換算、備援、帳號切換、版本衝突及快照處理。

尚未填入 Firebase 設定時，點登入會說明尚未啟用，不會假裝登入成功。正式啟用前需用兩個 Google 測試帳號確認資料隔離，並在兩個瀏覽器驗證同步、衝突、登出與重新登入。

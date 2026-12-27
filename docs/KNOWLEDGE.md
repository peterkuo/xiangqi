# xiangqi 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `xiangqi` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後 ≤ 150 行）。跨棋種共通憲法、UI/RWD、L1–L6 校準 SOP 與共用踩坑集中於 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## ⚠️ 待裁決衝突／待確認是否過時

- 本輪（v008）已依 `R106` 完成體檢修繕，請協調者後續安排下游 `../xiangqi-master` 單向同步（`sync-ui.mjs` + 重建 `offline.html`）。

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 打造一款沉靜、無印極簡、離線可用的實體木盤中國象棋 Web App，兼顧手機直向防誤觸與電腦寬螢幕大棋盤，讓各程度棋友都能隨時對弈、打譜、擺殘局與與親友連線切磋。

### 🏛️ 不可動憲法原則
1. **二人對戰棋類介面與功能母版**：本專案為 TaiOne 全系列二人對戰棋類之介面與體驗基準，亦為 `../xiangqi-master` 之單向 MIT 上游；嚴禁將 GPL-3.0 程式碼自 `xiangqi-master` 反向複製回本專案。
2. **純文字標準棋譜**：支援標準 Xiangqi FEN 與 PGN（自動辨識中文縱線記譜如「炮二平五」與 ICCS 如 `h2e2`），不處理私有二進位 `.xqf`。
3. **極簡零外部依賴**：實體木盤 SVG 與漢字棋子零外部字型與圖片 CDN；落子木聲以 Web Audio 合成，預設開啟並可在 `?` 關閉。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- 「我們提供，使用者可以不用；我們有了不提供，想要的使用者就覺得不貼心。一致的棋類體驗是重要的。」（確立本專案為二人對戰棋類完整功能母版，詳見 `TWO-PLAYER-GAME-SPEC.md`。）

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 用白話記錄平台限制、隱藏假設、技術取捨代價與未來升級選項。

- `2026-12-25`｜離線單檔與歷史快照靜態防護｜`tools/history.mjs` 會對 `offline.html` 套用 CSP 與儲存鍵隔離（僅放行 `localStorage.getItem/setItem/removeItem`），`tools/verify.mjs` 也會禁止 `location.reload` 與 `serviceWorker`／`fetch(` 出現在 `offline.html`。因此全域錯誤逃生列改用逐鍵 `removeItem` + `location.replace(...)`｜確保每版歷史快照離線安全且不白屏。
- `2026-12-25`｜純 JS AI 上限與特級大師分流｜純 JS 版秒開、體積輕、免下載權重，L1–L6 已校準穩定；對標人類頂尖職業棋力交由獨立 `xiangqi-master`（WASM/NNUE），本專案維持 MIT 輕量純 JS。
- `2026-12-25`｜無頭瀏覽器剪貼簿限制｜在未聚焦的無頭視窗直接呼叫 `clipboard.writeText` 會被拒絕，故 `app.js` 採先同步備援複製＋失敗顯示 `#copyFallbackRow`，真實使用者點擊手勢下正常複製並跳 1.8s `#appToast`。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- **操作與互動慣例**：兩段點擊走棋防手機誤觸；悔棋預設退回「玩家＋電腦」一整回合（電腦思考中按悔棋中止並退回玩家剛走的步）。
- **L1–L6 分級校準（v005 鎖版，v006 未改引擎）**：相鄰 5 組對戰勝率 74.2%–88.3%，P95 延遲 L1–L5 ≤ 205ms、L6 ≤ 741ms。
- **勝率評估呈現**：主顯示我方勝率 %＋箭頭；未選棋顯示全局前 3 好步，選中單顆棋子改顯示該子前幾好步。
- **R053 獨立分享入口**：右上角彎箭頭 `#quickShareBtn`（≥ 44×44px）開啟分享視窗，支援盤面圖 PNG＋網址原生分享、QR Code、複製殘局／打譜／房間連結（降級複製不洩漏私密內容），Toast 改為 1.8s 自動淡出不擠動版面。
- **R2 規範與穩健性（v006）**：`localStorage` 帶 `schemaVersion: 1`（無痛相容舊版無版本資料、損毀 JSON 自動清理降級）；新增全域 `error` / `unhandledrejection` 低調逃生列；補齊 `--radius`、`--tap-min: 44px`、`prefers-reduced-motion`、Open Graph meta、`?` 開說明與 `Esc` 收浮層、GitHub Actions CI（`tools/smoke.mjs`）。
- **保留中長期構想**：方案 2「本機離線拍照辨識棋盤（手動點四角拉正＋輕量 ONNX 棋子分類，結果送入擺殘局微調）」待日後另立階段規劃。

### 踩坑與解法（防重踩）
- `2026-12-25`｜`.pvp-banner` 與 `.pvp-code-input` 使用未定義 `var(--panel)` 變透明底色｜改用 `var(--surface)`。
- `2026-12-25`｜`--muted`（`#6c655a`）在 `--btn`（`#e7e2d5`）對比度僅 `4.45`（低於 WCAG AA 4.5）｜調深至 `#5c554b`（對比度 `5.69` on `--btn`、`6.51` on `--bg`）。
- `2026-12-25`｜`tools/history.mjs` 要求僅能從已推上 `origin/main` 的 commit 封存，v004／v005 曾漏封存｜已補封存至 `history/v004.html` 與 `history/v005.html`。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-27`（v010 / 長將不變作負規則修正）：依使用者實戰回報，修正象棋「單方長將 3 次重複誤判和棋」Bug（選項 A 標準規則）：`engine.js` `getGameStatus()` 追蹤 `historyChecks` 回溯兩輪重複循環，單方連續將軍判負（`perpetualCheck`），雙方互將或一般重複仍判和；`ai.js` 於根節點與搜尋樹將「將軍第 3 次重複」改判敗局分，避免 AI 劣勢長將騙和或自殺；補齊 18 語系長將勝敗文案並同步修繕 `../xiangqi-master`（v008）。
- `2026-12-26`（v008 / R106 體檢）：首次預設難度改為 Lv.2（保留已儲存偏好）；猜招模式自動暫停/鎖定評估並在退出/接手/換局自動恢復，新增兩段式「💡 提示」且獨立計次不灌水純命中率；`classics.js` 15 則古譜節選明標「精彩片段」且 `trap-02-qima13` 補齊完整 25 步棄馬十三招將死全譜；18 語系與 `README.md` 改為誠實純 JS Alpha-Beta 規格表述並清除 `ja`「詰将棋」跨棋種殘留。
- `2026-12-27`（v009 / Wave 1 金絲雀 v2+R163）：手機直向由 Grid 改 5 層 Flex 直列＋`.status-bar` 固定 `28px`，消除空 `#moveLog` 隱藏後底部按鈕暴長至 `309px` 之破版與開評估位移；實作 R163 6 組護眼色票＋自訂調色盤（`dialog`/徽章/紅字同步高對比，深色棋盤微降亮度 `0.93`）；補齊 `#evalBar` 細長勝率條、猜招 ±3% 好手同認、`#challenge=1` 不破梗分享、賽後 3 大失誤覆盤＋`xiangqi.mistakes` 錯題本、Pointer 拖曳上偏 `30px` 與認輸 3 秒確認。另發現 `stability-smoke` Gate 4 漏抓 309px 巨柱與塌陷疊蓋，已投遞 `R164`/`R165`。

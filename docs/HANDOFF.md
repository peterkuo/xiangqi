# 專案交接｜xiangqi（象棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v010）
- **授權**：MIT（輕量純 JS 版，同時作為所有二人對戰棋類介面母版與 `../xiangqi-master` 單向 UI + L1–L5 上游）。
- **正式站**：`https://peterkuo.github.io/xiangqi/`（Repo：`peterkuo/xiangqi`，分支 `main`）。
- **本輪更新（v010，2026-12-27 — 長將不變作負規則與 AI 避長將修正）**：
  - **規則引擎（`engine.js`）**：`getGameStatus()` 新增 `historyChecks` 參數，當局面第 3 次重複時回溯整個兩輪重複循環，單方每步皆將軍者依標準象棋規則直接判「長將判負」（`reason: 'perpetualCheck'`, `winner: 應將方`）；雙方互將或一般無將軍重複維持判和棋（`reason: 'repetition'`）。
  - **AI 搜尋與評估（`ai.js`）**：於 `negamax()`、`chooseMoveAsync()` 與 `evaluateMovesAsync()` 根節點，將「將軍導致第 3 次重複」改判為敗局分（`-MATE_SCORE + ply + 1`）而非 `0` 和棋分，防止電腦在劣勢時故意長將騙和或長將自殺。
  - **UI 與 18 語系（`app.js`、`locales.js`）**：同步追蹤 `historyChecks` 並於 18 語系補齊 `winPerpetual`、`losePerpetual`、`redWinsPerpetual`、`blackWinsPerpetual` 勝敗顯示；重建 `offline.html`（v010）並補齊 `tests/xiangqi.test.mjs` 回歸測試（32/32 PASS、`stability-smoke` 8/8 gates PASS）。
- **前版更新（v009，2026-12-27 Wave 1 金絲雀先鋒：對齊棋類 `v2` 憲法 ＋ `R163` 護眼校準色盤 ＋ `R105`/`R110`/`R115`/`R157`/`R161`）**：
  - **手機直向 390×844 改採 5 層 Flex 直列（修復 309px 巨柱按鈕）**：將 portrait `main` 由 Grid `minmax(0,1fr)` 改為 `display: flex; flex-direction: column;`（`.topbar` `44px` → `.status-bar` 固定 `28px` → `.board-stage` `flex: 0 0 auto` → `#moveLog` `flex: 1 1 auto` → `#playBar` `flex: 0 0 auto; margin-top: auto` 鎖定 `50px` 高），徹底消除空棋譜隱藏後按鈕被拉成 `309px` 巨柱的破版，且 `de`/`ar` RTL 0px 溢位、開評估 `0px` 位移。
  - **R163 護眼背景與功能區同步配色**：於「？」偏好設定新增預設暖米白＋5 組護眼高對比色票（羊皮紙 `#dfd9cb`、豆沙綠 `#d3dfd4`、霧藍冷灰 `#d4dce3`、書房深茶木 `#231f1b`、深夜炭墨 `#161918`）與自訂 `<input type="color">`（WCAG 相對亮度自動推導 `--surface`/`--btn`/`--line`/`--ink`/`--red` 高對比）；深色模式同步覆寫 `dialog`、徽章、確認框與紅字並微降棋盤亮度（`brightness(0.93)`），持久化至 `xiangqi.prefs`（18 語系完整）。
  - **細長勝率條＋思考圓點**：新增 `#evalBar`（桌機左緣 `12px` 垂直／手機上緣 `4px` 水平，零版面跳動）與 `#evalBtn.is-thinking` 脈衝圓點，並於 `?` 補齊勝率計算依據白話說明。
  - **猜招 v2（±3% 好手同認＋不破梗挑戰題分享）**：猜招模式下非原譜但快評勝率差 `≤ 3%` 判好手同認（`studyGuessGood`）；分享彈窗新增 `#shareChallengeCheck`（`#challenge=1`）直接進猜招不破梗。
  - **賽後 3 大關鍵失誤覆盤＋本機錯題本**：終局手動觸發背景掃描產生迷你 SVG 勝率曲線與跌幅前 3 大失誤跳步複盤（`#reviewStrip`）；實戰失誤與猜招答錯自動寫入 `xiangqi.mistakes`（上限 50 則），於 `#studyDialog` 新增「我的錯題本」分頁。
  - **移子雙模式拖曳與認輸防誤觸**：`#boardSvg` 加入 `touch-action: none`＋Pointer 拖曳（觸控上偏 `30px`、放大 `1.15x` 防拇指遮擋）；線上認輸加入 3 秒二次確認（R099）。
  - **金絲雀跨案提案**：已免詢問送出 **`R164`**（`id=2960`：`stability-smoke` Gate 4 漏抓棋盤疊蓋與 309px 巨柱按鈕）與 **`R165`**（`id=2961`：`stability-lint` R152 漏抓 `flex: 1 1 0` 手機棋盤塌陷）。
- **前版更新（v008，2026-12-26 依共通規範提案 `R106` 全面體檢與修繕）**：
  - **(1) 猜招防洩題＋兩段式提示**：進入猜招（`studyGuessMode`）自動暫停／隱藏 AI 評估箭頭與勝率並鎖定 `#studyEvalBtn`（退出猜招／從此接手／換局／退出打譜自動恢復原評估狀態）；新增 `#studyGuessHintBtn`（第 1 下標示起點棋子金色虛線圈、第 2 下顯示正解金色虛線箭頭，使用提示另計 `{hints}` 次、不灌水純命中 `{hits}/{tries}` 與純命中率 `{pct}%`）。
  - **(2) 內建歷史經典名局完整性核對**：`classics.js` 中 15 局 `ancient` 古譜節選均明確標註「`精彩片段 · `」／「`Highlight · `」；`trap-02-qima13`（順炮棄馬十三招）補齊為經 `engine.js` 100% 驗證之完整 25 步（13 回合）將死全譜（`mate: true`）；`opening`（25）／`tactics`（30，皆已驗將死或困斃勝）／`endgame`（15）維持原樣。
  - **(3) 棋譜紀錄編號慣例＋18 語系淨化**：核對棋譜卡片採半回合步數（`1. 炮二平五` `2. 包8平5`）與狀態列「第 `{n}` 手」／副標題「`{n}` 步」一致（`draw_fiftyMove`「六十回合無吃子」對應 120 半步）；統一 `en` 的 `studyReturnMain`／`studyBranchBanner` 為 `move {n}`、補齊 18 語系 `studyPliesUnit`／猜招文案翻譯，並移除 `ja.setupBanner` 跨棋種殘留字眼「詰将棋」。
  - **(4) 引擎棋力宣稱誠實專業（18 語系＋`README.md`）**：全站無誇大 ELO 宣稱；更新 18 語系 `level6`（「引擎極限」／「Engine Max」等）與 `helpLevels` 以及 `README.md`（同步修正 `#level=1..6` 與 6 級名稱），改為誠實陳述純 JS Alpha-Beta 引擎規格（靜態搜尋、Zobrist 置換表、開局庫）與實際變因（各級節點／時間預算與裝置運算速度）。
  - **(5) 首次預設難度改為新手友善 Lv.2**：調整 `config.js` 與 `app.js` `defaultLevel: 2`，並保留 `localStorage` 已儲存的難度偏好。
- **前版更新（v007，2026-12-26 依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）**：
  - **手機首屏精簡與開評估 0 跳動**：移除手機直向開啟「◎ 評估」時撐出第二排的 `.action-bar.eval-open` 下拉列，改由狀態列輕量膠囊 `#evalAssumePill` 一鍵直達 `?` 偏好設定內含明確文字標籤的「假設我方／對手強度」選單，棋盤零垂直抖動；開局零步隱藏 `#moveLog`、預設 AI 模式隱藏 `#modeBadge`、將 `#language` 收進 `?` 偏好設定，手機頂欄收斂為單列且全部 `.topbar` 控件達 `44px`（`--tap-min`）；`newGameShort` 縮短為 `New`／`新局` 避免 390px 截字。
  - **新局長按確認保護（R099）與殘局標準開局入口**：將 `.hold-confirm-btn` / `.hold-fill` 正式接線至 `#newGameBtn` 與 `#restartEndgameBtn`（棋局進行中須長按 0.65 秒填滿進度條才重置，短按跳 Toast 提示，棋局結束或未落子則單擊即開，支援滑鼠／觸控／鍵盤 Enter 與 Space）；殘局模式下獨立保留 `#editEndgameBtn`（「重新擺設殘局」）並讓 `#newGameBtn` 明確可開標準新局。
  - **分享視窗精簡、`?` 說明收斂、快捷鍵與殭屍清理**：`#quickShareBtn` 純分享模式收斂為「1 主強調按鈕（分享局面圖與連結）＋ 2 輔助卡片（QR Code／複製連結）＋ 精簡核取選項（含步法打譜連結／電腦回應前快照）」；`#helpDialog` 的 Siri 捷徑收進 `<details id="shortcutsDetails">`；正常對局補上桌機快捷鍵（`Z` 悔棋、`Y` 前進、`F` 換邊、`E` 評估）；清除 `app.js` 內 7 個廢棄幽靈 DOM 綁定與 `updateStartupStatus()`。
- **前版更新（v006，2026-12-25 R2 規範升級、UI 打磨與 CI）**：
  - **四層知識庫**：重整 [KNOWLEDGE.md](KNOWLEDGE.md) 對齊 `webapp-kit` 四層結構（≤ 150 行）。
  - **防禦性前端**：`PREFS_KEY`／`STATE_KEY` 加入 `schemaVersion: 1`（相容舊資料、損毀 JSON 自動清除降級）；新增全域 `error` / `unhandledrejection` 底部逃生列（18 語系，「重新載入／重設設定」，不使用禁用字 `location.reload` 或 `localStorage.clear()`）。
  - **Design Tokens、無障礙與 UI 打磨**：補齊 `--radius: 12px`、`--tap-min: 44px`、`@media (prefers-reduced-motion: reduce)`；修正 `.pvp-banner` 與 `.pvp-code-input` 未定義 `var(--panel)` 的透明底色 Bug；調深 `--muted`（`#6c655a` → `#5c554b`）讓 `--btn` 上對比度達 WCAG AA `5.69:1`；`#quickShareBtn`、`#help`、`.icon-close`、`.setup-actions button`、`.study-controls button` 全達 `44×44px`；補齊桌機 hover 與 `<dialog>` 淡入過渡。
  - **微互動、快捷鍵與 SEO/OG**：Toast 自動淡出由 `2.6s` 改為 `1.8s`（`popover="manual"` 不擠動版面）；補齊全域 `?` 開啟說明、`Esc` 收合 inline 浮層；補齊 Open Graph（`og:type`、`og:title`、`og:description`、`og:url`、`og:image`）。
  - **R053 分享鍵**：右上角獨立彎箭頭 `#quickShareBtn` 既有存在且已強化觸控面積至 `44×44px`，開啟純分享面板支援 `navigator.share`（含 PNG＋網址）／QR Code／複製乾淨網址。
  - **歷史版本封存與 CI**：補封存漏存的 `v004`、`v005` 至 `history/`；新增 [tools/smoke.mjs](../tools/smoke.mjs) 與 [.github/workflows/verify.yml](../.github/workflows/verify.yml)。

## 檔案分工
- `engine.js`：中國象棋完整規則、長將／將帥對臉／殘局合法性驗證、標準 FEN / ICCS / 中文縱線記譜與 PGN 匯出入。
- `ai.js`：已校準 6 級純 JS Alpha-Beta 引擎（本輪未更動）與三檔漸進評估（依 `opponentLevel` 換算勝率）。
- `app.js` / `style.css` / `locales.js`：無印木盤 SVG、兩段點擊、名局打譜（`classics.js`）、擺殘局、獨立分享／QR、線上 P2P＋觀戰、18 語系、逃生列與 `schemaVersion`。
- `version.js` / `sw.js` / `offline.html` / `history/`：版號 `v006`、瀏覽器／安裝版快取隔離、`Ctrl+S` 單檔離線版、歷史快照 `v001`–`v005`。
- `tools/smoke.mjs` / `.github/workflows/verify.yml`：GitHub Actions CI（靜態／單元／無頭瀏覽器／Pages 線上煙霧檢查）。

## 驗證、建置與下游同步指令
```powershell
node tools/prepare-preview.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/xiangqi.test.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs
# 若修改 UI 或 ai.js，須由協調者另行安排單向同步至大師版：
node ../xiangqi-master/tools/sync-ui.mjs; node ../xiangqi-master/tools/offline.mjs
```

## 已驗收項目（v009）
- `node tools/offline.mjs`：重建 `offline.html`（`v009`）PASS。
- `node --test tools/verify.mjs tests/xiangqi.test.mjs`：**31/31 PASS**（含 18 語系 329 keys、100 名局與 25 步棄馬十三招、Lv.2 預設、誠實引擎宣稱、`offline.html`、`history` 隔離驗證）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs xiangqi`：**PASS**（0 error, 0 warn）。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs xiangqi`：**PASS**（8/8 gates）。
- 無頭 Edge CDP E2E 實測（含 R115 `Browser.setDownloadBehavior: deny`）：0 error；桌機 `1280×800` `#evalBar` 顯示且 `boardShift=0px`、R163 深茶木與自訂 `#112233` 實機生效（`dialog` 同步轉深色、`--ink: #f2f0eb`）、QR `<svg>` 渲染可見、`#language` 不在 `<header>`、`#otherApps` 在 `?`；手機 `390×844`（預設 / `de` / `ar` RTL）0 溢位、頂列 `44px`、狀態→棋盤間距 `4px`、零重疊、底部按鈕 `50px`（修前 `309px`）、開評估 `0px` 位移；`file://` `offline.html` 6 色票正常載入。

## 待辦與提醒
- **下游同步**：本輪（v009）異動 UI 與 18 語系（未改 `engine.js` / `ai.js`），請協調者後續安排下游 `../xiangqi-master` 單向同步（`sync-ui.mjs` + 重建 `offline.html`）。
- **公開清單同步**：即將／已透過 `directory-queue.mjs` 投遞 `v009` 至 `webApps` 待處理佇列。
- **獨立中長期構想（未動工）**：方案 2「本機離線拍照辨識棋盤（四角透視拉正 + 輕量 ONNX 模型）」。

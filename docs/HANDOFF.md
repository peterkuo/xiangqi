# 專案交接｜xiangqi（象棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v008）
- **授權**：MIT（輕量純 JS 版，同時作為所有二人對戰棋類介面母版與 `../xiangqi-master` 單向 UI + L1–L5 上游）。
- **正式站**：`https://peterkuo.github.io/xiangqi/`（Repo：`peterkuo/xiangqi`，分支 `main`）。
- **本輪更新（v008，2026-12-26 依共通規範提案 `R106` 全面體檢與修繕，已提交並推送至 `origin/main`）**：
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

## 已驗收項目（v008）
- `node tools/offline.mjs`：重建 `offline.html`（`v008`）PASS。
- `node --test tools/verify.mjs tests/xiangqi.test.mjs`：**31/31 PASS**（含 18 語系、100 名局與 25 步棄馬十三招將死驗證、Lv.2 預設、誠實引擎宣稱與無跨棋種殘留、`offline.html`、`history` 隔離驗證）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs xiangqi`：**PASS**（0 error, 0 warn）。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs xiangqi`：**PASS**（5/5 gates：乾淨載入、損毀 localStorage 自癒、桌機/手機直向/手機橫向 0 溢位、離線操作、快速連點）。
- 無頭 Edge CDP E2E 實測：確認首次載入預設 Lv.2、記憶使用者改選 Lv.5、猜招自動暫停鎖定評估、兩段式提示（起點虛線圈 → 正解虛線箭頭）與不灌水純命中率、退出猜招／換局／從此接手自動恢復評估、390×844 0 水平溢位與 0 錯誤。

## 待辦與提醒
- **下游同步**：本輪（v008）修改了 `version.js`、`config.js`、`index.html`、`app.js`、`locales.js`、`classics.js`、`README.md`、`tests/xiangqi.test.mjs`、`offline.html`，未觸碰 `../xiangqi-master`（依跨案隔離規則）；請協調者後續安排單向同步。
- **公開清單同步**：已透過 `directory-queue.mjs` 投遞 `v008` 至 `webApps` 待處理佇列。
- **獨立中長期構想（未動工）**：方案 2「本機離線拍照辨識棋盤（四角透視拉正 + 輕量 ONNX 模型）」。

# 專案交接｜xiangqi（象棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v007）
- **授權**：MIT（輕量純 JS 版，同時作為所有二人對戰棋類介面母版與 `../xiangqi-master` 單向 UI + L1–L5 上游）。
- **正式站**：`https://peterkuo.github.io/xiangqi/`（Repo：`peterkuo/xiangqi`，分支 `main`）。
- **本輪更新（v007，2026-12-26 依 `docs/REVIEW.md` 完成 Top 3 與關鍵 Bug 修繕）**：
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

## 已驗收項目（v007）
- `node tools/offline.mjs`：重建 `offline.html`（`v007`）PASS。
- `node --test tools/verify.mjs tests/xiangqi.test.mjs`：**27/27 PASS**（含 18 語系、100 名局、`offline.html`、`history` 完整隔離驗證）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs xiangqi`：**PASS**（0 error, 0 warn）。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs xiangqi`：**PASS**（5/5 gates：乾淨載入、損毀 localStorage 自癒、桌機/手機直向/手機橫向 0 溢位、離線操作、快速連點）。

## 待辦與提醒
- **下游同步**：本輪（v007）修改了 `index.html`、`style.css`、`app.js`、`locales.js`，未觸碰 `../xiangqi-master`（依跨案隔離規則）；請協調者後續安排單向同步。
- **公開清單同步**：本輪未修改 `webApps` 清單（已透過 `directory-queue.mjs` 或由協調者統一批次同步版號至 `v007`）。
- **獨立中長期構想（未動工）**：方案 2「本機離線拍照辨識棋盤（四角透視拉正 + 輕量 ONNX 模型）」。

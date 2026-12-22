# 專案交接｜xiangqi（象棋）

## 目標與使用情境
- 提供手機、平板與電腦皆可離線遊玩的極簡無印木質中國象棋，開頁即下、自動保留進度。
- 內建 5 級自適應 AI、連續悔棋／前進、換手翻盤、勝率箭頭評估、殘局擺盤模式、標準 FEN／PGN 存讀棋譜與 URL 參數啟動。

## 使用者已確認的偏好、專案例外及原因
- **先 Local、先不 GH**：目前僅於本機 `C:\projects\webApp\xiangqi` 實作與預覽，尚未初始化 Git、未提交、未推送 GitHub。
- **悔棋步幅**：預設一次退回「你＋電腦」一整回合；電腦思考中按悔棋則中止思考並退回玩家剛走的步。
- **評估顯示**：主顯示「我方勝率 %」+ 箭頭；未選棋顯示前 3 好步，點選單顆棋子顯示該子前幾好步。
- **走棋操作**：兩段點擊為主，防手機滑偏誤觸。
- **棋譜格式**：第一版支援純文字標準 Xiangqi FEN 與 PGN（自動辨識中文縱線記譜如「炮二平五」與 ICCS 座標如 `h2e2`），不處理私有二進位 `.xqf`。
- **Siri 捷徑**：本機階段已完成 18 語系三步說明與 URL 參數；正式簽署 `.shortcut` 待上線 HTTPS 後產製。

## 檔案分工、資料保存、版本與快取機制
- `engine.js`：中國象棋完整規則、殘局合法性驗證、FEN / ICCS / 中文縱線記譜與 PGN 匯出入（純 JS，無 DOM 依賴）。
- `ai.js`：5 級 AI（Alpha-Beta、迭代加深、靜態延伸、置換表）、跨裝置時間與節點上限保護、非阻塞分時演算（相容 `file://` 單檔）與勝率評估。
- `app.js`：SVG 木盤與棋子繪製、兩段點擊、殘局擺盤、棋譜視窗、URL 參數啟動、Web Audio 木頭落子音效、`localStorage` 進度保存。
- `locales.js`：18 語系翻譯與主語系回退。
- `version.js`：`v001`；`sw.js` 隔離瀏覽器與安裝版快取。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產出獨立 `offline.html`，內嵌 `style.css`、`version.js`、`locales.js`、`engine.js`、`ai.js`、`app.js` 與 MIT 授權全文。
- 圖示（`tools/icons.mjs`）、木盤 SVG 與 Web Audio 落子聲皆為原創程式產製，無第三方外部素材。

## 本機預覽、測試、建置及發布指令
```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/xiangqi.test.mjs
node tools/preview.mjs
```

## 已測項目與結果、實機待測項目
- 自動測試：`node --test tools/verify.mjs tests/xiangqi.test.mjs` **24/24 通過**（16 項 webapp-kit 規範與離線單檔驗證 + 8 項象棋規則、殘局驗證、中文/ICCS 棋譜匯出入與 5 級 AI / 勝率評估測試）。
- 本機產物：`icons/app-180.png`、`app-192.png`、`app-512.png` 與獨立單檔 `offline.html` 已產出並通過一致性驗證。
- 待測項目：桌面瀏覽器互動、手機／平板實機觸控、螢幕安全區、離線安裝與語音捷徑實機驗收。

## 已知限制與下一步
- 尚未初始化 Git、未登記 Local 清單或公開清單、未發布 GitHub Pages。
- **後續分支計畫（已記錄待辦）**：待本輕量 MIT 版 `xiangqi` 介面與手感調整定案後，另開獨立專案規劃「**特級大師版**」：
  - 整合 Pikafish 單執行緒 WASM + NNUE（採 GPL-3.0 專案例外授權，並以 Base64 內嵌達成 `Ctrl+S` 單檔離線遊玩）。
  - 一併評估「**本機離線拍照辨識（方案 2）**」：手動點棋盤四角透視拉正 + 輕量 ONNX 象棋棋子分類模型，辨識結果先送入擺殘局微調。
- 下一步：請使用者本機試玩 6 級強化 AI 與 3 檔漸進式評估後，決定是否微調或進行本機 Git 存檔。

# 專案交接｜xiangqi（象棋）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v005）
- **授權**：MIT（輕量純 JS 版，同時作為所有二人對戰棋類介面母版與 `../xiangqi-master` 單向 UI + L1–L5 上游）。
- **正式站**：`https://peterkuo.github.io/xiangqi/`（Repo：`peterkuo/xiangqi`）。
- **近期更新（v005）**：完成 L1–L6 分級校準（`tools/calibrate-levels.mjs`），相鄰 5 組勝率全落於 74.2%–88.3%，P95 延遲 L1–L5 ≤ 205ms、L6 ≤ 741ms；已同步移植校準後的 L1–L5 至 `../xiangqi-master/lite-ai.js` 並重建 `offline.html`。

## 檔案分工
- `engine.js`：中國象棋完整規則、長將／將帥對臉／殘局合法性驗證、標準 FEN / ICCS / 中文縱線記譜（如「炮二平五」）與 PGN 匯出入。
- `ai.js`：已校準 6 級純 JS Alpha-Beta 引擎（迭代加深、靜態延伸、置換表、跨裝置節點上限）與三檔漸進評估（依 `opponentLevel` 換算勝率）。
- `app.js` / `style.css` / `locales.js`：無印木盤 SVG、兩段點擊、名局打譜（`classics.js`）、擺殘局、獨立分享／QR、線上 P2P＋觀戰、18 語系。
- `version.js` / `sw.js` / `offline.html`：版號 `v005`、瀏覽器／安裝版快取隔離、`Ctrl+S` 單檔離線版。

## 驗證、建置與下游同步指令
```powershell
node tools/offline.mjs
node --test tools/verify.mjs tests/xiangqi.test.mjs
node tools/calibrate-levels.mjs
node tools/preview.mjs
# 若修改 UI 或 ai.js，須單向同步至大師版：
node ../xiangqi-master/tools/sync-ui.mjs; node ../xiangqi-master/tools/offline.mjs
```

## 已驗收項目
- `tools/verify.mjs`：16/16 PASS；L1–L6 校準全綠燈（相鄰 74.2%–88.3%、確定性與一步必殺 0% 漏殺）。
- 後續獨立待辦（未動工）：方案 2「本機離線拍照辨識棋盤（四角透視拉正 + 輕量 ONNX 模型）」。

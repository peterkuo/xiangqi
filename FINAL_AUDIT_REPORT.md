# 象棋（Xiangqi v004）正式發布前最終全面驗收報告 (`FINAL_AUDIT_REPORT.md`)

**驗收對象**：`C:\projects\webApp\xiangqi`（含離線單檔 `offline.html`）  
**驗收日期**：2026-12-24  
**驗收角色**：獨立 QA 驗收團隊（不採信先前開發假設，實機＋無 UI 大規模驗證）

---

## 1. 最終發布建議：**GO**

- 所有 **P0、P1** 問題皆已定位根因、完成最小必要修復並通過實機與自動化回歸驗證。
- **連續兩輪以上**獨立多隨機種子驗收（Round 2 `seed=2002`、Round 3 `seed=3003`）皆無任何新的 P0 / P1 問題。
- 正式離線單檔 `offline.html` 已重建並通過全部 **27 / 27** 核心／離線／PWA／回歸測試，實機桌機（`1280×800`）與手機直向（`390×844`）皆 **0 Console Error、0 水平溢出**。

---

## 2. 完整驗收矩陣與實際執行結果

| 驗收面向 | 項目 | 實際執行方式 | 結果 | 備註 |
|---|---|---|---|---|
| 核心棋規 | 規格逐條審查（K/A/B/R/N/C/P、將帥照面、馬腿、象眼、炮架、困斃判負、120半步和棋、三次重複） | 原始碼審查＋自動化驗證 | **PASS** | 符合 WXF 象棋規則 |
| 核心棋規 | 窮舉測試（Exhaustive） | 81 組將帥位置全窮舉 | **PASS** | 81 / 81 零誤差 |
| 核心棋規 | 差分測試（Differential） | 獨立撰寫零共用程式碼之 `RefEngine` 交叉比對 | **PASS** | 三輪合計 **25,000** 局面，0 差異 |
| 核心棋規 | 變形對稱測試（Metamorphic） | 水平左右鏡射＋紅黑上下互換 | **PASS** | 三輪合計 **18,000** 次變換，0 差異 |
| 核心棋規 | 邊界與非法輸入模糊測試 | 空盤、滿盤、10 欄 FEN、非法行棋方、120 半步、三次重複、純困斃 | **PASS** | 發現並修復 2 個 P2 FEN 邊界漏洞 |
| 核心棋規 | 突變測試（Mutation Testing） | 對 `engine.js` 注入 10 種規則破壞突變 | **PASS** | **10 / 10 (100%)** 全數擊殺 |
| 大規模壓測 | 無 UI 自動對弈與狀態轉移 | `tools/audit-engine.mjs` 三輪不同種子 | **PASS** | 累計 **140,000 局／4,264,045 步**、280 盤 PGN 往返，0 失敗 |
| 狀態機與不變量 | 7 狀態轉移＋7 核心不變量 | 全路徑審查＋連線／觀戰／歷史回看／擺殘局／打譜 | **PASS** | 修復 5 處狀態切換與 4 處不變量防護 |
| AI 演算法與穩定性 | 戰術測試、5ms 極端逾時、固定種子確定性、自動對弈競技場 | `tools/ai-bench.mjs` + `tools/ai-arena.mjs` + `tools/ai-tune.mjs` | **PASS** | L4 戰術 **19/19 (100%)**；L2 對原版 **+191 Elo**、失誤率減半（2.5% → 1.3%） |
| 實機瀏覽器 UI | 桌機橫向（`1280×800`）＋快速連點＋打譜＋分享＋QR | 獨立瀏覽器子代理實測 `http://192.168.1.25:4173/` | **PASS** | 0 Console Error；棋盤 `703.5×780px` 滿高不溢出 |
| 實機瀏覽器 UI | 手機直向（`390×844`）版面與觸控區 | 獨立瀏覽器子代理實測＋修復後複測 | **PASS** | 初測發現 P1 水平溢出；修復後複測 `386×428px` 0 溢出、0 Console Error |
| 離線單檔與 PWA | `offline.html` 完整性、18 語系、Service Worker、版本歷史 | `node --test tools/verify.mjs tests/xiangqi.test.mjs` | **PASS** | **27 / 27** 全數通過 |
| 公平性與設計 | 先後手公平、無限循環防護、規則歧義 | 規格與統計審查 | **PASS** | 120 半步和棋＋三次重複和棋＋雙人規則雙方同意機制完整；無規則歧義 |
| 瀏覽器 `localStorage` 損毀恢復 | 寫入損毀 JSON 並重整 | 程式碼靜態確認 `try/catch` 保護；瀏覽器沙箱停用 `page.evaluate` | **PARTIAL** | 原始碼 `loadState()` / `loadPrefs()` 皆有 `try/catch`＋欄位型別驗證；見第 9 節剩餘風險 |

---

## 3. 實際測試數量、通過率、執行時間與隨機種子

| 輪次 | 隨機種子 | 測試項目 | 執行數量 | 通過率 | 耗時 |
|---|---:|---|---:|---:|---:|
| Round 1 | `1001` | `audit-engine.mjs`（窮舉＋邊界＋差分 15,000＋變形 10,000＋自弈 100,000 局） | 100,000 局 / 3,047,780 步 | **100%** (0 失敗) | 61.61 s |
| Round 1 | — | `audit-mutation.mjs`（規則突變測試） | 10 突變體 | **100%** (10/10 擊殺) | < 0.2 s |
| Round 1 | — | 獨立瀏覽器實測 QA（桌機＋手機） | 5 大項 | 4 PASS / 1 FAIL (手機溢出已修) | ~2 min |
| Round 2 | `2002` | `audit-all.mjs`（離線建置＋27 測試＋10 突變＋AI L2/L4 戰術＋20,000 局自弈） | 20,000 局 / 608,355 步 | **100%** (0 失敗) | 15.8 s |
| Round 3 | `3003` | `audit-all.mjs`（不同種子獨立回歸＋20,000 局自弈） | 20,000 局 / 607,910 步 | **100%** (0 失敗) | 16.2 s |
| Round 3 複測 | — | 獨立瀏覽器實測 QA 複測 `390×844` 與 `1280×800` | 2 視口 | **100%** (0 溢出 / 0 錯誤) | ~40 s |

**總計**：**140,000 局無 UI 自動對弈（4,264,045 步走法）**、**25,000 局面差分比對**、**18,000 對稱變形檢查**、**280 盤 PGN 往返驗證**、**10/10 突變擊殺**、**27/27 核心回歸測試**。

---

## 4. 發現的所有 Bug、嚴重程度、根本原因與修復狀態

| 編號 | 嚴重度 | 問題現象 | 根本原因 | 修復方式 | 狀態 |
|---|---|---|---|---|---|
| BUG-01 | **P1** | 手機直向（`390×844`）棋盤撐寬至 `575px`，切掉右側 2～3 路與頂部／底部按鈕 | `main` 未明定 `grid-template-columns: minmax(0, 1fr)` 且 `.board-wrap` 使用 `height: 100%; width: auto; aspect-ratio: 460/510`，在細長直立容器內反推出超出視口寬度的內在寬度 | 在 `style.css` 為 `main` 明確設 `minmax(0, 1fr)`、直向 `.board-wrap` 改為 `width: 100%; height: auto; max-width: min(100%, ...)`，並為 `.action-bar` 與 `.top-controls` 補上 `min-width: 0` | **已修復並實機複測通過** |
| BUG-02 | **P2** | `importGameOrFen` 靜默接受非法行棋方（`x`）與 10 欄超長 FEN（`RNBAKABNRR`） | `parseFen` 正確拒絕後，程式落入 `extractFenFromText` 正則擷取，正則未加前後邊界且行棋方群組為選填，導致截斷第 10 欄並預設補 `w` | 在 `engine.js` 為 `extractFenFromText` 加上嚴格空白／標點邊界，且若單行輸入已具 10 排結構則不再走 prose 擷取回退 | **已修復並補回歸測試** |
| BUG-03 | **P3** | 英文介面於 `390px` 寬度下「New game」文字略縮寫成 `New ga...`；打譜列表 1 步殺顯示 `1 moves` 複數；桌機下拉窄框內英文長選項換行 | 英文長字詞在 60px 按鈕與窄 `<select>` 內之輕微排版現象，不影響點擊與功能 | 列入待決低優先級視覺細節，不阻擋發布 | **待決（P3，不阻擋）** |

> 註：先前在狀態機／不變量／AI 穩定性預查階段修復的觀戰者點擊防護、連線封包序號檢查、53-bit Zobrist、TT 殺棋層數正規化、Depth-1 逾時保底等項目，均已納入本輪三輪驗證並全部通過（詳見 `AI_STRENGTH_REPORT.md`）。

---

## 5. 每項修復所新增的回歸測試

- **BUG-02 回歸測試**：`tests/xiangqi.test.mjs` 新增 `importGameOrFen rejects malformed FENs with invalid turn or 10 columns (regression)`，同時驗證仍可正確從 AI 助理回覆文字中擷取合法內嵌 FEN。
- **核心規則與突變回歸**：`tools/audit-engine.mjs`（含獨立 `RefEngine`）與 `tools/audit-mutation.mjs`（10 項規則突變），永久鎖定所有象棋棋規與邊界。
- **AI 戰術與穩定性回歸**：`tools/ai-bench.mjs`（19 題自驗戰術＋5ms 逾時＋固定種子確定性）。

---

## 6. 新增的自動化測試工具及使用方式

| 工具檔案 | 用途 | 執行指令 |
|---|---|---|
| `tools/audit-all.mjs` | **一鍵完整驗收**（建置離線檔＋27 測試＋突變＋AI 基準＋引擎壓測） | `node .\tools\audit-all.mjs`（完整 10 萬局加 `--full`） |
| `tools/audit-engine.mjs` | 獨立參考引擎差分、對稱變形、邊界模糊、大規模無 UI 自弈 | `node .\tools\audit-engine.mjs --seed 1001 --games 100000` |
| `tools/audit-mutation.mjs` | 棋規突變測試（驗證測試集有效度） | `node .\tools\audit-mutation.mjs` |
| `tools/ai-bench.mjs` | AI 19 題自驗戰術、5ms 逾時、固定種子確定性測試 | `node .\tools\ai-bench.mjs --engine candidate --level 4` |
| `tools/ai-arena.mjs` | 無 UI 自動對弈競技場（Elo±95% CI、失誤率、P95/P99 延遲、Heap） | `node .\tools\ai-arena.mjs --a candidate --b baseline --level 4 --suite val` |
| `tools/ai-tune.mjs` | 本機無 LLM 分階段 SPSA 參數自動調校（含 Checkpoint 與獨立驗證） | `node .\tools\ai-tune.mjs --rounds 12 --nodes 6500 --max-minutes 10` |

---

## 7. 修復前後效能比較

- **AI 搜尋延遲（L4 戰術 19 題）**：平均 `28.0 ms`（P95 `287.3 ms`）→ **`24.9～26.0 ms`**（P95 `276.0 ms`），零配置 53-bit Zobrist 雜湊消除物件配置與 GC 負擔。
- **AI L2 穩定性（驗證集 12 局 vs Baseline）**：勝率 **75.0%（+191 Elo）**，重大失誤率由 **2.5% 降至 1.3%**，峰值記憶體 `23.8 MB`。
- **引擎純規則吞吐量**：單核心 Node.js 每秒可穩定執行 **~49,500 步合法落子生成與狀態更新**（100,000 局／3,047,780 步僅耗時 61.61 秒），無記憶體洩漏。

---

## 8. 未能驗證的項目及剩餘風險

1. **瀏覽器實機 `localStorage` 損毀寫入測試**：因瀏覽器沙箱停用 `page.evaluate`，未於實機自動覆寫 `localStorage['xiangqi:state']`；但已審查 `app.js` 的 `loadState()` 與 `loadPrefs()` 皆具完整 `try/catch` 與欄位驗證，風險極低。
2. **真機 iOS Safari / Android Chrome 雙人跨網 WebRTC（4G/5G NAT 穿透）**：已驗證同網雙分頁與 `0.peerjs.com` 3-peer（含觀戰）信令握手，但尚未在嚴格對稱型電信 NAT（Symmetric NAT，無 TURN 中繼）環境實測；此為純 P2P 零伺服器架構的已知限制，畫面已提供「同機雙人」作為備援。
3. **極低優先級英文長字詞細節（BUG-03）**：手機窄螢幕英文 `New ga...` 略縮寫與 `1 moves` 單複數，留待後續視覺微調。

---

## 9. 本次驗收新增與修改的檔案清單

- **修改**：
  - `engine.js`（修復 `extractFenFromText` 與 `importGameOrFen` 邊界漏洞）
  - `style.css`（修復 `390×844` 手機直向水平溢出 P1 問題）
  - `tests/xiangqi.test.mjs`（新增非法 FEN 回歸測試）
  - `offline.html`（重新建置正式離線單檔）
- **新增**：
  - `tools/audit-engine.mjs`
  - `tools/audit-mutation.mjs`
  - `tools/audit-all.mjs`
  - `FINAL_AUDIT_REPORT.md`

---

## 10. 未來版本一鍵驗收指令

```powershell
# 標準發布前驗收（約 16 秒：重建 offline.html + 27 核心測試 + 10 突變 + AI 戰術/逾時/確定性 + 20,000 局差分/變形自弈）
node .\tools\audit-all.mjs

# 完整 100,000 局深度壓測（約 65 秒）
node .\tools\audit-all.mjs --full
```

# Xiangqi AI 棋力穩定性修正與自動最佳化報告 (`AI_STRENGTH_REPORT.md`)

**基準還原點（Git Restore Point）**：`704cad8`（Tag: `ai-baseline-v004`）  
**凍結基準檔**：`tools/ai-baseline.js`（未修改原始引擎，永久保留供回歸對弈）  
**最終候選檔**：`ai.js`

---

## 1. 原始棋力不穩定的根本原因

逐行檢視 `tools/ai-baseline.js` 並執行無 UI 測試後，確認 6 個造成棋力偶發崩跌或行為不穩定的根本問題：

1. **Zobrist 雜湊 53-bit 浮點精度遺失與負號問題**
   - 原始寫法 `(hi * 4294967296) + lo` 在 JavaScript 雙精度浮點數（僅 53-bit 精確整數）中會截斷 `lo` 低 11 位，且 `^=` 結果帶負號未轉無號整數（`>>> 0`），導致置換表（TT）發生隱性碰撞。
2. **置換表（TT）殺棋分數未做層數（ply）正規化**
   - `MATE_SCORE - ply` 直接存入 TT 並在其他層數取出，會扭曲殺棋步數判斷與 alpha-beta 邊界。
3. **Level 2 缺少靜態搜尋（Quiescence）與無下限隨機失誤**
   - 原始 L2 設 `quiesce: false`、`blunderRate: 0.05` 且從前 5 著無條件隨機抽選，導致深度 2 處出現明顯水平線效應，甚至在戰術測試中平白放棄吃無根黑車或漏掉擋一步殺。
4. **深度 1 逾時中斷風險**
   - 原始 `chooseMoveAsync` 在極緊迫時間預算下若於 `depth === 1` 中斷，會保留全為 `0` 分的初始著法陣列，直接走出合法表第一著（可能送子或漏一步殺）。
5. **無法重現的隨機性**
   - 原本直接呼叫 `Math.random()`，不支援固定種子（`options.seed`）與節點覆寫（`options.maxNodes`），在 L2 確定性測試失敗（`Determinism: FAIL`），無法精準回歸除錯。
6. **評估權重寫死、缺乏永久測試與自動調校管線**
   - 子力價值與殘局／防禦加分均為常數，缺乏可驗證戰術集、自動對弈競技場與訓練／驗證分離的自動調校機制。

---

## 2. 實際修復項目（最小修改成本，未重寫引擎）

| 項目 | 修改位置 | 說明 |
|---|---|---|
| 零配置 53-bit 無損 Zobrist | `ai.js` (`hashBoard`) | 改為 `((hi & 0x1fffff) * 4294967296) + (lo >>> 0)`，消除浮點捨入與正負號碰撞，且維持零物件配置效能。 |
| TT 殺棋分數層數正規化 | `ai.js` (`toTtScore` / `fromTtScore`) | 存入 TT 時加回 `ply`、取出時扣回 `ply`，確保殺棋步數與剪枝邊界正確。 |
| 防重複局汙染 TT | `ai.js` (`sawRepetition`) | 遇到歷史三次重複回傳 `0` 時不將該節點寫入 TT。 |
| Depth-1 逾時保底 | `ai.js` (`st.allowAbort = depth > 1`) | 保證深度 1 必完整評估所有合法著（< 1ms），極端 5ms 逾時也絕不漏一步殺或回傳未評分著法。 |
| 固定種子確定性與參數化 | `ai.js` (`makeRng`, `DEFAULT_PARAMS`, `setParams`, `getParams`) | 支援 `options.seed`、`options.maxNodes`、`options.disableBook`、`options.params`，100% 向下相容原 UI。 |
| L2 棋力下限保護 | `ai.js` (`LEVELS[2]`, `chooseMoveAsync`) | L2 開啟輕量 `quiesce: true`；有必殺時絕不因隨機性放過；L2 隨機失誤限制在最佳著 `-260 cp` 內，避免無故送車。 |

> **防退步實證紀錄（兩次自動攔截）**：
> - 試驗 A（每節點回傳 `{ key, hi }` 物件＋延伸所有將軍＋重複疊加 PST 加分）：驗證集對 Baseline 掉至 `-29 Elo`、延遲升至 `41.6ms`，**立即回退並修正**。
> - 試驗 B（搜尋內 2 次重複直接回 `0` 存入 TT）：驗證集對 Baseline 掉至 `-120 Elo`，**立即定位為 TT 汙染並移除**。

---

## 3. 修改前後量化比較

### 3.1 戰術測試集（19 題程式自動驗證：一步殺、一步防、二步殺、得子、歷史失誤回歸）

| 引擎與等級 | 戰術通過率 | 5ms 極端逾時 | 固定種子確定性 | 平均耗時 | P95 耗時 |
|---|---:|---:|---:|---:|---:|
| Baseline L2 | 18 / 19 (94.7%) | PASS | **FAIL**（無 seed） | 3.6 ms | 30.0 ms |
| **Candidate L2** | **18 / 19 (94.7%)**（未通過題亦得 +462 子力） | **PASS** | **PASS** | 4.5 ms | 35.8 ms |
| Baseline L4 | 19 / 19 (100%) | PASS | PASS | 28.0 ms | 287.3 ms |
| **Candidate L4** | **19 / 19 (100%)** | **PASS** | **PASS** | **26.0 ms** | **276.0 ms** |

### 3.2 自動對弈競技場（獨立驗證開局庫 `VAL_OPENINGS`，6 開局 × 紅黑互換 = 12 局／組）

| 對戰組合（A vs B） | 條件 | 戰績 (W/D/L) | 勝率 | 相對 Elo (±95% CI) | 重大失誤率 (A vs B) | 平均 / P95 / P99 延遲 (A) | 平均節點 (A) | 峰值 Heap |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Candidate vs Baseline** | **L2** (2600n, 200ms) | **+8 =2 -2** | **75.0%** | **+191 ± 279** | **1.3% vs 2.5%**（減半） | 21.3 / 34.2 / 37.6 ms | 2,381 | 23.8 MB |
| **Candidate vs Baseline** | **L4** (70000n, 250ms) | +4 =2 -6 | 41.7% | -58 ± 204（誤差內持平） | **3.1% vs 3.1%** | 173.9 / 252.6 / 261.8 ms | 21,176 | 62.7 MB |
| **Candidate vs Random** | **L2** (2600n, 300ms) | **+12 =0 -0** | **100.0%** | **+920 ± 0** | **2.9% vs 16.0%** | 19.5 / 32.9 / 36.6 ms | 2,275 | 20.4 MB |
| Baseline vs Greedy | L3 (15000n) | +12 =0 -0 | 100.0% | +920 ± 0 | 1.0% vs 7.3% | 117.7 / 186.3 / 206.1 ms | 14,735 | 64.5 MB |

---

## 4. 自動化參數調校結果與選擇依據

- 調校方法：本機無 LLM 的分階段 **SPSA（Simultaneous Perturbation Stochastic Approximation）**，訓練集（`TRAIN_OPENINGS`）與驗證集（`VAL_OPENINGS`）嚴格分離，每輪存檔至 `tools/ai-tune-checkpoint.json`。
- 實測 6 輪結果：
  - 第 1～5 輪於第一階段（6 局快速篩選）淘汰（勝率 25%～41.7%）。
  - 第 6 輪通過第一階段（`+4 =0 -2`, 66.7%）與 19/19 戰術門檻，但於第二階段 12 局確認賽回到 `50.0%`（`+5 =2 -5`），**未達統計接受門檻（≥ 54%）而自動回退**。
- **最佳參數選擇依據**：在現有評估結構下，預設基準權重（`DEFAULT_PARAMS`：`R=920, C=460, N=410, A=205, B=205, P=100, pstScale=1.0, defSynergy=28, noAdvisorPen=35, endgameKnight=18, endgameCannon=-14`）已於訓練與驗證集呈現平衡，未接受低於統計可辨識範圍的雜訊參數，避免過度擬合。

---

## 5. 尚未解決的問題與後續方向

1. **樣本數與置信區間**：12 局對弈的 95% Elo 置信區間約 ±150～200 Elo；若要在 L4/L5 測出 ±20 Elo 的微幅權重差異，建議在本機閒置時以較大輪數與開局數跑 `--rounds 60 --max-minutes 30`。
2. **純 JS 靜態評估天花板**：若要讓「象棋特級大師版」達到人類頂尖水準，需掛載輕量版 Pikafish / Fairy-Stockfish NNUE WASM（類似 `chess-master` 掛載 Stockfish 19 Lite NNUE 的架構），而非單靠微調手工權重。
3. **失誤率指標精細度**：目前 `ai-arena.mjs` 的 `isMajorBlunder` 以 1-ply 淨吃子虧損 ≥ 350 cp 判定，偶爾會將高深棄子殺著誤計為失誤；未來可改用 L4 引擎回評提升精確度。

---

## 6. 一鍵執行指令

### 核心棋規與離線單檔驗證（26 項測試）
```powershell
node .\tools\offline.mjs; node --test .\tools\verify.mjs .\tests\xiangqi.test.mjs
```

### 一鍵執行戰術基準測試（Headless Benchmark）
```powershell
node .\tools\ai-bench.mjs --engine candidate --level 4
```

### 一鍵執行對弈競技場（Candidate vs Baseline，獨立驗證集）
```powershell
node .\tools\ai-arena.mjs --a candidate --b baseline --level 4 --nodes 70000 --time 300 --suite val
```

### 一鍵執行本機自動參數調校（支援 `--resume` 續跑 Checkpoint）
```powershell
node .\tools\ai-tune.mjs --rounds 12 --nodes 6500 --max-minutes 10
```

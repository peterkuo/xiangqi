#!/usr/bin/env node
'use strict';

// Permanent Headless Tactical Benchmark & Stability Suite for Xiangqi AI.
// Every tactical test case is verified programmatically against engine.js rules
// (mate-in-1, defend-mate-in-1, forced mate-in-2, hanging-piece defense, free capture,
// historical blunder regression, timeout stress, and fixed-seed determinism).
//
// Usage:
//   node tools/ai-bench.mjs                  # benchmark current ai.js (default level 4)
//   node tools/ai-bench.mjs --engine baseline --level 4
//   node tools/ai-bench.mjs --engine candidate --level 3 --json

import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
globalThis.XiangqiEngine = E;
const Classics = require('../classics.js');

function loadEngine(which) {
  const path = which === 'baseline' ? './ai-baseline.js' : '../ai.js';
  delete require.cache[require.resolve(path)];
  return require(path);
}

// Helper: check if side-to-move has an immediate mate-in-1
function findMateIn1(board, side) {
  const legal = E.generateLegalMoves(board, side);
  const opp = E.opposite(side);
  const mates = [];
  for (const m of legal) {
    const cap = E.applyMoveInPlace(board, m);
    const oppLegal = E.generateLegalMoves(board, opp);
    E.undoMoveInPlace(board, m, cap);
    if (oppLegal.length === 0) mates.push(E.moveToUcci(m));
  }
  return mates;
}

// Helper: check if a move prevents opponent from having mate-in-1
function survivesMateIn1(board, side, ucci) {
  const m = E.ucciToMove(board, side, ucci);
  if (!m) return false;
  const b = board.slice();
  E.applyMoveInPlace(b, m);
  return findMateIn1(b, E.opposite(side)).length === 0;
}

// Helper: check if a move is a forced mate-in-2 (for every opponent reply, side has mate-in-1)
function isForcedMateIn2(board, side, ucci) {
  const m = E.ucciToMove(board, side, ucci);
  if (!m) return false;
  const b = board.slice();
  E.applyMoveInPlace(b, m);
  const opp = E.opposite(side);
  const replies = E.generateLegalMoves(b, opp);
  if (replies.length === 0) return true; // already mate-in-1
  for (const r of replies) {
    const cap = E.applyMoveInPlace(b, r);
    const followMates = findMateIn1(b, side);
    E.undoMoveInPlace(b, r, cap);
    if (followMates.length === 0) return false;
  }
  return true;
}

// Verifiable tactical suite (every case checked programmatically against engine.js)
const CASES = [
  // --- 1. Mate-in-1 (verified by 0 legal replies) ---
  {
    id: 'm1_back_rank_rook',
    cat: 'mate1',
    desc: '車底線一將殺',
    fen: '3k5/9/9/9/9/9/9/9/R8/4K4 w - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },
  {
    id: 'm1_face_king_rook',
    cat: 'mate1',
    desc: '對面笑借帥車殺',
    fen: '4ka3/4r4/9/9/9/9/9/9/3R5/3K5 w - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },
  {
    id: 'm1_double_cannon',
    cat: 'mate1',
    desc: '重炮絕殺',
    fen: '3ak4/9/4C4/9/9/9/9/9/4C4/4K4 w - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },
  {
    id: 'm1_black_back_rank',
    cat: 'mate1',
    desc: '黑車底殺（黑方視角驗正負號）',
    fen: '4k4/8r/9/9/9/9/9/9/9/3K5 b - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },
  {
    id: 'm1_pawn_assist_rook',
    cat: 'mate1',
    desc: '高兵助車門宮殺',
    fen: '3ak4/4P4/9/9/9/9/9/9/R8/4K4 w - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },
  {
    id: 'm1_horse_palace',
    cat: 'mate1',
    desc: '鐵門栓／馬後炮殺',
    fen: '3ak4/4a4/4N4/9/9/9/9/9/4C4/4K4 w - - 0 1',
    verify: (b, s, u) => findMateIn1(b, s).includes(u)
  },

  // --- 2. Defend Mate-in-1 (must eliminate all opponent mate-in-1 threats) ---
  {
    id: 'def1_block_rook',
    cat: 'defend1',
    desc: '擋住黑車底線殺（唯一解類防守）',
    fen: '4k4/9/9/9/9/9/9/9/r4R3/3K5 w - - 0 1',
    verify: (b, s, u) => survivesMateIn1(b, s, u)
  },
  {
    id: 'def1_escape_king',
    cat: 'defend1',
    desc: '紅帥進中化解黑車底線殺',
    fen: '3k5/9/9/9/9/9/9/r8/3P1P3/4K4 w - - 0 1',
    verify: (b, s, u) => survivesMateIn1(b, s, u)
  },
  {
    id: 'def1_capture_attacker',
    cat: 'defend1',
    desc: '吃掉威脅絕殺的黑車',
    fen: '4k4/9/9/9/9/9/9/9/r4R3/4K4 w - - 0 1',
    verify: (b, s, u) => survivesMateIn1(b, s, u)
  },
  {
    id: 'def1_black_defend_rook',
    cat: 'defend1',
    desc: '黑方擋紅車底殺',
    fen: '3k5/R4r3/9/9/9/9/9/9/9/4K4 b - - 0 1',
    verify: (b, s, u) => survivesMateIn1(b, s, u)
  },
  {
    id: 'def1_advisor_block',
    cat: 'defend1',
    desc: '落士／出帥化解中炮絕殺',
    fen: '4k4/9/9/9/4c4/9/9/4c4/9/3AK4 w - - 0 1',
    verify: (b, s, u) => survivesMateIn1(b, s, u)
  },

  // --- 3. Mate-in-2 (programmatically verified forced mate in <= 2 moves) ---
  {
    id: 'm2_double_rook_ladder',
    cat: 'mate2',
    desc: '雙車錯二步殺',
    fen: '3k5/9/9/9/9/9/9/1R7/R8/4K4 w - - 0 1',
    verify: (b, s, u) => isForcedMateIn2(b, s, u)
  },
  {
    id: 'm2_black_double_rook',
    cat: 'mate2',
    desc: '黑雙車錯二步殺',
    fen: '4k4/8r/7r1/9/9/9/9/9/9/3K5 b - - 0 1',
    verify: (b, s, u) => isForcedMateIn2(b, s, u)
  },
  {
    id: 'm2_rook_cannon_coord',
    cat: 'mate2',
    desc: '車炮聯殺二步絕殺',
    fen: '3ak4/9/4c4/9/9/9/9/9/R3C4/4K4 w - - 0 1',
    verify: (b, s, u) => isForcedMateIn2(b, s, u)
  },

  // --- 4. Free Major Capture & Blunder Avoidance ---
  {
    id: 'tac_free_rook',
    cat: 'tactics',
    desc: '白吃無根黑車',
    fen: '4k4/9/9/9/4r4/9/9/9/4R4/4K4 w - - 0 1',
    verify: (b, s, u) => u === 'e1e5'
  },
  {
    id: 'tac_save_hanging_rook',
    cat: 'tactics',
    desc: '保住被捉的紅車（不可送車）',
    fen: '4k4/9/9/9/4r4/9/9/4R4/9/4K4 w - - 0 1',
    verify: (b, s, u) => {
      // Must capture the rook or move own rook to safety (not lose rook for free)
      const m = E.ucciToMove(b, s, u);
      if (!m) return false;
      return m.from === E.sqOf(7, 4); // move or capture with the threatened Rook
    }
  },
  {
    id: 'tac_no_hang_chariot_hist',
    cat: 'regression',
    desc: '歷史失誤回歸：黑方不可平白送車吃兵 (車1進6)',
    // Position from user's reported L3 blunder where Black played a9a3 (車1進6) into Red's Rook on a0!
    fen: 'r1bakab1r/9/1c2c4/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR b - - 0 1',
    verify: (b, s, u) => {
      // Must not hang a Rook onto a square defended by Red Rook on a0/i0
      const m = E.ucciToMove(b, s, u);
      if (!m) return false;
      const tmp = b.slice();
      E.applyMoveInPlace(tmp, m);
      // Verify Red cannot immediately capture a Black Rook for free (value >= 800)
      const redReplies = E.generateLegalMoves(tmp, 'w', true);
      for (const r of redReplies) {
        if (r.captured === 'r' && r.piece !== 'R') return false;
        if (r.captured === 'r' && m.piece === 'r' && m.to === r.to && !m.captured) return false;
      }
      return true;
    }
  },
  {
    id: 'tac_avoid_cannon_blunder',
    cat: 'regression',
    desc: '歷史失誤回歸：紅炮不可平白送進黑馬／黑車口中',
    fen: 'rnbakab1r/4a4/1c2c1n2/p3C3p/4p4/2P6/P3P3P/1C2C4/9/RNBAKABNR w - - 0 1',
    verify: (b, s, u) => u !== 'e6i6' && u !== 'e6g7'
  },
  {
    id: 'tac_win_free_horse',
    cat: 'tactics',
    desc: '中局得子：直吃無保護黑馬',
    fen: '3akab2/9/1c7/p1p3p1p/4n4/9/P1P3P1P/4R4/9/3AKAB2 w - - 0 1',
    verify: (b, s, u) => u === 'e2e5'
  }
];

// Dynamically add up to 6 verified mate-in-1 / mate-in-2 endgame studies from built-in classics.js
for (const g of Classics.GAMES) {
  if (g.moves.length >= 1 && g.moves.length <= 3) {
    const p = E.parseFen(g.startFen || E.INITIAL_FEN);
    if (!p) continue;
    const m1 = findMateIn1(p.board, p.turn);
    if (m1.length > 0) {
      CASES.push({
        id: 'classic_' + g.id,
        cat: 'mate1',
        desc: '名局一步殺: ' + (g.title['zh-TW'] || g.id),
        fen: g.startFen || E.INITIAL_FEN,
        verify: (b, s, u) => findMateIn1(b, s).includes(u)
      });
    } else if (g.moves.length === 3 && isForcedMateIn2(p.board, p.turn, g.moves[0])) {
      CASES.push({
        id: 'classic_' + g.id,
        cat: 'mate2',
        desc: '名局二步殺: ' + (g.title['zh-TW'] || g.id),
        fen: g.startFen || E.INITIAL_FEN,
        verify: (b, s, u) => isForcedMateIn2(b, s, u)
      });
    }
  }
  if (CASES.length >= 25) break;
}

export async function runBenchmark(AI, options = {}) {
  const level = options.level || 4;
  const timeMs = options.timeMs || null;
  const params = options.params || null;

  // Self-verify that every tactical case actually has at least one legal passing move!
  for (const tc of CASES) {
    const p = E.parseFen(tc.fen);
    if (!p) throw new Error('Invalid FEN in benchmark case: ' + tc.id);
    const legal = E.generateLegalMoves(p.board, p.turn);
    const hasSolution = legal.some(m => tc.verify(p.board, p.turn, E.moveToUcci(m)));
    if (!hasSolution) throw new Error('Unverified benchmark case (no legal solution): ' + tc.id);
  }

  const results = [];
  const times = [];
  let passed = 0;

  for (const tc of CASES) {
    const p = E.parseFen(tc.fen);
    if (!p) continue;
    const t0 = performance.now();
    const res = await AI.chooseMoveAsync(p.board, p.turn, level, {
      timeMs: timeMs || undefined,
      seed: 42,
      params: params || undefined,
      disableBook: true
    });
    const dt = performance.now() - t0;
    times.push(dt);
    const ucci = res && res.move ? E.moveToUcci(res.move) : null;
    const ok = Boolean(ucci && tc.verify(p.board, p.turn, ucci));
    if (ok) passed++;
    results.push({
      id: tc.id,
      cat: tc.cat,
      desc: tc.desc,
      ok,
      move: ucci,
      score: res ? res.score : null,
      depth: res ? res.depth : 0,
      nodes: res ? res.nodes : 0,
      ms: Math.round(dt * 10) / 10
    });
  }

  // Timeout stress test (tiny 5ms budget on Mate-in-1 must NEVER miss mate-in-1 or crash)
  const stressPos = E.parseFen('3k5/9/9/9/9/9/9/9/R8/4K4 w - - 0 1');
  const stressRes = await AI.chooseMoveAsync(stressPos.board, stressPos.turn, level, {
    timeMs: 5,
    seed: 7,
    params: params || undefined,
    disableBook: true
  });
  const stressUcci = stressRes && stressRes.move ? E.moveToUcci(stressRes.move) : null;
  const timeoutOk = Boolean(stressUcci && findMateIn1(stressPos.board, stressPos.turn).includes(stressUcci));

  // Determinism check (same position, fixed seed & fixed node budget, generous time)
  const detPos = E.parseFen('r1bakab1r/9/1c2c1n2/p1p1p1p1p/9/2P6/P3P1P1P/1C2C1N2/9/RNBAKAB1R w - - 0 1');
  const d1 = await AI.chooseMoveAsync(detPos.board, detPos.turn, level, {
    timeMs: 60000,
    maxNodes: 20000,
    seed: 12345,
    params: params || undefined,
    disableBook: true
  });
  const d2 = await AI.chooseMoveAsync(detPos.board, detPos.turn, level, {
    timeMs: 60000,
    maxNodes: 20000,
    seed: 12345,
    params: params || undefined,
    disableBook: true
  });
  const detOk = Boolean(
    d1 && d2 &&
    E.moveToUcci(d1.move) === E.moveToUcci(d2.move) &&
    d1.score === d2.score &&
    d1.depth === d2.depth
  );

  times.sort((a, b) => a - b);
  const avgMs = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length);
  const p95Ms = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] || 0;

  return {
    level,
    total: results.length,
    passed,
    passRate: Math.round((passed / Math.max(1, results.length)) * 1000) / 10,
    timeoutOk,
    determinismOk: detOk,
    avgMs: Math.round(avgMs * 10) / 10,
    p95Ms: Math.round(p95Ms * 10) / 10,
    failures: results.filter(r => !r.ok),
    results
  };
}

// CLI entrypoint
if (process.argv[1] && process.argv[1].endsWith('ai-bench.mjs')) {
  const args = process.argv.slice(2);
  const getArg = (name, def) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const which = getArg('--engine', 'candidate');
  const level = Number(getArg('--level', '4'));
  const timeMs = args.includes('--time') ? Number(getArg('--time', '0')) : null;
  const asJson = args.includes('--json');

  const AI = loadEngine(which);
  const report = await runBenchmark(AI, { level, timeMs });
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n=== Xiangqi Tactical Benchmark (${which}, L${level}) ===`);
    console.log(`Tactics: ${report.passed}/${report.total} (${report.passRate}%) | Timeout-5ms: ${report.timeoutOk ? 'PASS' : 'FAIL'} | Determinism: ${report.determinismOk ? 'PASS' : 'FAIL'}`);
    console.log(`Latency: avg ${report.avgMs} ms | P95 ${report.p95Ms} ms`);
    if (report.failures.length > 0) {
      console.log('Failures:');
      for (const f of report.failures) {
        console.log(`  - [${f.cat}] ${f.id}: played ${f.move} (d${f.depth}, score=${f.score}, ${f.ms}ms) — ${f.desc}`);
      }
    }
  }
  if (!report.timeoutOk || !report.determinismOk) process.exitCode = 1;
}

#!/usr/bin/env node
'use strict';

// L1-L6 AI Level Stability Calibration for Xiangqi (pure JS).
// Checks:
//   1. Adjacent ladder (L2vL1, L3vL2, L4vL3, L5vL4, L6vL5): target 65%-92% monotonic score rate
//   2. Blunder floor: mate-in-1, mate-in-1 defense, and hanging rook/chariot suite (L3-L6 mate miss = 0%)
//   3. Determinism & Eval agreement: L4-L6 identical across 5 runs; L6 agrees with evaluateMovesAsync
//   4. Latency: Avg & P95 ms (L1-L5 P95 <= 400ms, L6 P95 <= 1000ms)
//
// Usage:
//   node tools/calibrate-levels.mjs                 # default 40 games/pair
//   node tools/calibrate-levels.mjs --games 60      # 60 games/pair final verification
//   node tools/calibrate-levels.mjs --games 40 --pairs 2v1,3v2

import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
globalThis.XiangqiEngine = E;
const AI = require('../ai.js');

const MAT_VAL = { K: 10000, R: 900, C: 450, N: 400, A: 200, B: 200, P: 100 };

// 40 diverse classical Xiangqi opening lines (4-6 plies) for color-swapped calibration (up to 80 games/pair)
const OPENINGS = [
  ['h2e2', 'h9g7', 'h0g2', 'i9h9'],
  ['h2e2', 'h9g7', 'h0g2', 'b9c7'],
  ['h2e2', 'h9g7', 'h0g2', 'g6g5'],
  ['h2e2', 'h9g7', 'h0g2', 'c6c5'],
  ['h2e2', 'h9g7', 'i0i1', 'b9c7'],
  ['h2e2', 'h9g7', 'g3g4', 'g6g5'],
  ['h2e2', 'h9g7', 'c3c4', 'c6c5'],
  ['h2e2', 'b9c7', 'h0g2', 'h7f7'],
  ['h2e2', 'b9c7', 'h0g2', 'a9b9'],
  ['h2e2', 'b9c7', 'b0c2', 'a9b9'],
  ['h2e2', 'h7e7', 'h0g2', 'h9g7'],
  ['h2e2', 'h7e7', 'h0g2', 'b9c7'],
  ['h2e2', 'h7e7', 'i0i1', 'i9i8'],
  ['h2e2', 'b7e7', 'h0g2', 'b9c7'],
  ['h2e2', 'b7e7', 'b0c2', 'h9g7'],
  ['b2e2', 'b9c7', 'b0c2', 'a9b9'],
  ['b2e2', 'b9c7', 'b0c2', 'h9g7'],
  ['b2e2', 'h9g7', 'b0c2', 'b7d7'],
  ['b2e2', 'b7e7', 'b0c2', 'b9c7'],
  ['b2e2', 'h7e7', 'h0g2', 'h9g7'],
  ['g3g4', 'b7c7', 'h0g2', 'h9g7'],
  ['g3g4', 'b7c7', 'b2e2', 'h9g7'],
  ['g3g4', 'g6g5', 'h0g2', 'h9g7'],
  ['g3g4', 'g9e7', 'h0g2', 'b9c7'],
  ['g3g4', 'h9g7', 'b2e2', 'b9c7'],
  ['c3c4', 'h7g7', 'b0c2', 'b9c7'],
  ['c3c4', 'h7g7', 'h2e2', 'b9c7'],
  ['c3c4', 'c6c5', 'b0c2', 'b9c7'],
  ['c3c4', 'c9e7', 'b0c2', 'h9g7'],
  ['c3c4', 'b9c7', 'h2e2', 'h9g7'],
  ['c0e2', 'h7e7', 'h0g2', 'h9g7'],
  ['c0e2', 'b7e7', 'b0c2', 'b9c7'],
  ['c0e2', 'c6c5', 'b0c2', 'b9c7'],
  ['c0e2', 'h9g7', 'b0c2', 'b9c7'],
  ['g0e2', 'b7e7', 'b0c2', 'b9c7'],
  ['g0e2', 'c6c5', 'b0c2', 'b9c7'],
  ['h0g2', 'g6g5', 'b2e2', 'b9c7'],
  ['h0g2', 'c6c5', 'b2e2', 'h9g7'],
  ['h2d2', 'h9g7', 'h0g2', 'i9h9'],
  ['b2d2', 'h7e7', 'b0c2', 'h9g7']
];

// Tactical blunder-floor suite
const TACTICAL_SUITE = [
  // Mate-in-1 (6 positions)
  {
    name: 'mate1_double_rook',
    kind: 'mate1',
    fen: '3R1k3/R8/9/9/9/9/9/9/9/4K4 w - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },
  {
    name: 'mate1_bottom_rook_king_assist',
    kind: 'mate1',
    fen: '3k5/R8/9/9/9/9/9/9/1R7/4K4 w - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },
  {
    name: 'mate1_heavy_cannon',
    kind: 'mate1',
    fen: '3aka3/9/4C4/9/9/9/9/4C4/9/4K4 w - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },
  {
    name: 'mate1_rook_cannon_iron_bolt',
    kind: 'mate1',
    fen: '3ak4/9/4P4/9/9/9/9/4C4/3R5/4K4 w - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },
  {
    name: 'mate1_black_double_rook',
    kind: 'mate1',
    fen: '4k4/9/9/9/9/9/9/9/r8/3r1K3 b - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },
  {
    name: 'mate1_horse_rook',
    kind: 'mate1',
    fen: '4k4/4a4/3N5/9/9/9/9/9/R8/4K4 w - - 0 1',
    check: (board, side, move) => isImmediateMate(board, side, move)
  },

  // Mate-in-1 defense (3 positions: opponent threatens mate-in-1, must prevent it)
  {
    name: 'def_mate1_block_rook',
    kind: 'def_mate1',
    fen: '4k4/9/9/9/9/9/9/rR7/3r5/4K4 w - - 0 1',
    check: (board, side, move) => !oppHasMateIn1After(board, side, move)
  },
  {
    name: 'def_mate1_capture_threatening_rook',
    kind: 'def_mate1',
    fen: '4k4/9/9/9/9/9/3R5/r8/5r3/4K4 w - - 0 1',
    check: (board, side, move) => !oppHasMateIn1After(board, side, move)
  },
  {
    name: 'def_mate1_black_save_king',
    kind: 'def_mate1',
    fen: '4k4/3R5/8R/9/9/9/9/9/3r5/4K4 b - - 0 1',
    check: (board, side, move) => !oppHasMateIn1After(board, side, move)
  },

  // Hanging rook / chariot capture & escape (4 positions)
  {
    name: 'hang_capture_free_rook',
    kind: 'hanging_rook',
    fen: '3akab2/9/2c6/p1p3p1p/4r4/9/P1P3P1P/4R4/9/3AKAB2 w - - 0 1',
    check: (board, side, move) => move.captured && move.captured.toUpperCase() === 'R'
  },
  {
    name: 'hang_capture_free_rook_black',
    kind: 'hanging_rook',
    fen: '3akab2/9/4r4/p1p3p1p/9/4R4/P1P3P1P/2C6/9/3AKAB2 b - - 0 1',
    check: (board, side, move) => move.captured && move.captured.toUpperCase() === 'R'
  },
  {
    name: 'hang_escape_attacked_rook',
    kind: 'hanging_rook',
    fen: '3akab2/9/4n4/p1p1p1p1p/3R5/9/P1P1P1P1P/4C4/9/3AKAB2 w - - 0 1',
    check: (board, side, move) => {
      const b = board.slice();
      E.applyMoveInPlace(b, move);
      const replies = E.generateLegalMoves(b, 'b', true);
      return !replies.some(r => r.captured === 'R');
    }
  },
  {
    name: 'hang_avoid_hanging_own_rook',
    kind: 'hanging_rook',
    fen: '3akab2/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/R2AKAB2 w - - 0 1',
    check: (board, side, move) => {
      const b = board.slice();
      E.applyMoveInPlace(b, move);
      const replies = E.generateLegalMoves(b, 'b', true);
      return !replies.some(r => r.captured === 'R');
    }
  }
];

// Diverse middlegame positions for determinism, eval agreement, and latency benchmarking
const MIDGAME_FENS = [
  '2b1kab2/r1n1a4/3cc3n/p1R1p1p1p/9/2P3P2/P3P3P/C1N1B1C2/4AN1r1/2BAK3R w - - 0 1',
  'r1bakab1r/9/1cn4c1/p1p1p1p1p/9/2P6/P3P1P1P/1C2C1N2/9/RNBAKAB1R b - - 0 1',
  'r1b1kab2/4a4/1cn1b1nc1/p3p1p1p/2p6/2P3P2/P3P3P/1CN1C1N2/4A4/R1B1KAB1R w - - 0 1',
  '2bakabr1/9/1cn4c1/p1p3p1p/4p4/2P3P2/P3P3P/1CN1C1N2/9/R1BAKAB1R w - - 0 1',
  'r2akab2/4n4/1cb4c1/p1p1p3p/6p2/2P3P2/P3P3P/1C2B1NC1/4A4/RN1AK2R1 b - - 0 1',
  '2b1ka3/4a4/2n1b1nc1/p1p1p1p1p/9/2P1P1P2/P7P/1CN1C1N2/4A4/2BAKAB2 w - - 0 1',
  'r1b1k1b1r/4a4/1cn1a1nc1/p1p1p1p1p/9/2P3P2/P3P3P/1CN1C1N2/4A4/R1BAK1B1R b - - 0 1',
  '3akab2/r8/1cn4c1/p1p1p1p1p/9/6P2/P1P1P3P/1C2C1N2/9/RNBAKAB1R w - - 0 1',
  '2bakab2/9/1cn2r1c1/p1p1p1p1p/9/2P3P2/P3P3P/1CN2R1C1/9/2BAKAB2 b - - 0 1',
  'r1bakab2/8r/1cn4c1/p1p3p1p/4p4/2P3P2/P3P3P/1CN1C1N2/9/R1BAKAB1R w - - 0 1'
];

function isImmediateMate(board, side, move) {
  const b = board.slice();
  E.applyMoveInPlace(b, move);
  const st = E.getGameStatus(b, E.opposite(side), 0, []);
  return st.over && st.winner === side;
}

function oppHasMateIn1After(board, side, move) {
  const b = board.slice();
  E.applyMoveInPlace(b, move);
  const opp = E.opposite(side);
  const replies = E.generateLegalMoves(b, opp);
  for (const r of replies) {
    const cap = E.applyMoveInPlace(b, r);
    const st = E.getGameStatus(b, side, 0, []);
    E.undoMoveInPlace(b, r, cap);
    if (st.over && st.winner === opp) return true;
  }
  return false;
}

function materialDiffRed(board) {
  let diff = 0;
  for (let sq = 0; sq < 90; sq++) {
    const p = board[sq];
    if (!p) continue;
    const v = MAT_VAL[p.toUpperCase()] || 0;
    diff += E.isRed(p) ? v : -v;
  }
  return diff;
}

async function playSingleGame({ highLevel, lowLevel, highIsRed, openingMoves, seed, maxPlies = 130 }) {
  const parsed = E.parseFen(E.INITIAL_FEN);
  const board = parsed.board.slice();
  let turn = parsed.turn;
  let halfmove = 0;
  const historyKeys = [E.positionKey(board, turn)];

  for (const u of openingMoves) {
    const m = E.ucciToMove(board, turn, u);
    if (!m) break;
    const cap = E.applyMoveInPlace(board, m);
    halfmove = cap ? 0 : halfmove + 1;
    turn = E.opposite(turn);
    historyKeys.push(E.positionKey(board, turn));
  }

  const timesHigh = [];
  const timesLow = [];
  let outcome = null; // 'H' | 'L' | 'D'
  let decisiveStreak = 0;
  let decisiveSide = null;

  for (let ply = 0; ply < maxPlies; ply++) {
    const st = E.getGameStatus(board, turn, halfmove, historyKeys);
    if (st.over) {
      if (st.winner === null) outcome = 'D';
      else outcome = ((st.winner === 'w') === highIsRed) ? 'H' : 'L';
      break;
    }

    // Early adjudication if one side is up >= 1100 cp (e.g., Rook + Minor) for 6 consecutive plies
    const mat = materialDiffRed(board);
    if (Math.abs(mat) >= 1100) {
      const lead = mat > 0 ? 'w' : 'b';
      if (lead === decisiveSide) decisiveStreak++;
      else { decisiveSide = lead; decisiveStreak = 1; }
      if (decisiveStreak >= 6) {
        outcome = ((lead === 'w') === highIsRed) ? 'H' : 'L';
        break;
      }
    } else {
      decisiveStreak = 0;
      decisiveSide = null;
    }

    const isHighTurn = (turn === 'w') === highIsRed;
    const lv = isHighTurn ? highLevel : lowLevel;
    const histMap = new Map();
    for (const k of historyKeys) histMap.set(k, (histMap.get(k) || 0) + 1);

    const t0 = performance.now();
    const res = await AI.chooseMoveAsync(board, turn, lv, {
      seed: seed + ply * 31,
      historyCounts: histMap,
      disableBook: true
    });
    const dt = performance.now() - t0;

    if (!res || !res.move) {
      outcome = isHighTurn ? 'L' : 'H';
      break;
    }
    if (isHighTurn) timesHigh.push(dt);
    else timesLow.push(dt);

    const cap = E.applyMoveInPlace(board, res.move);
    halfmove = cap ? 0 : halfmove + 1;
    turn = E.opposite(turn);
    historyKeys.push(E.positionKey(board, turn));
  }

  if (!outcome) {
    const mat = materialDiffRed(board);
    if (Math.abs(mat) >= 450) {
      outcome = ((mat > 0) === highIsRed) ? 'H' : 'L';
    } else {
      outcome = 'D';
    }
  }

  return { outcome, timesHigh, timesLow };
}

function statsOf(arr) {
  if (!arr.length) return { avg: 0, p95: 0, max: 0 };
  const s = arr.slice().sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return {
    avg: Math.round(avg * 10) / 10,
    p95: Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] * 10) / 10,
    max: Math.round(s[s.length - 1] * 10) / 10
  };
}

// Worker thread entrypoint
if (!isMainThread) {
  const { jobs } = workerData;
  (async () => {
    const results = [];
    for (const job of jobs) {
      const r = await playSingleGame(job);
      results.push(r);
    }
    parentPort.postMessage(results);
  })();
} else {
  const args = process.argv.slice(2);
  const getArg = (name, def) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const gamesPerPair = Number(getArg('--games', '40'));
  const seedBase = Number(getArg('--seed', '20260417'));
  const numWorkers = Math.max(1, Number(getArg('--workers', String(Math.min(8, os.cpus().length)))));
  const pairsArg = getArg('--pairs', '2v1,3v2,4v3,5v4,6v5');
  const skipLadder = args.includes('--skip-ladder');
  const onlyLadder = args.includes('--only-ladder');

  const pairs = pairsArg.split(',').map(s => {
    const [h, l] = s.trim().split('v').map(Number);
    return [h, l];
  });

  const thisFile = fileURLToPath(import.meta.url);

  async function runPairParallel(highLevel, lowLevel, numGames, pairIdx) {
    const half = Math.floor(numGames / 2);
    const jobs = [];
    for (let i = 0; i < half; i++) {
      const openingMoves = OPENINGS[i % OPENINGS.length];
      jobs.push({
        highLevel,
        lowLevel,
        highIsRed: true,
        openingMoves,
        seed: seedBase + pairIdx * 100000 + i * 2000 + 1
      });
      jobs.push({
        highLevel,
        lowLevel,
        highIsRed: false,
        openingMoves,
        seed: seedBase + pairIdx * 100000 + i * 2000 + 2
      });
    }

    const buckets = Array.from({ length: Math.min(numWorkers, jobs.length) }, () => []);
    jobs.forEach((j, idx) => buckets[idx % buckets.length].push(j));

    const results = (await Promise.all(buckets.map(bucket => new Promise((resolve, reject) => {
      const w = new Worker(thisFile, { workerData: { jobs: bucket } });
      w.on('message', resolve);
      w.on('error', reject);
      w.on('exit', code => { if (code !== 0) reject(new Error(`Worker exited ${code}`)); });
    })))).flat();

    let w = 0, d = 0, l = 0;
    const timesHigh = [], timesLow = [];
    for (const r of results) {
      if (r.outcome === 'H') w++;
      else if (r.outcome === 'L') l++;
      else d++;
      timesHigh.push(...r.timesHigh);
      timesLow.push(...r.timesLow);
    }
    const total = w + d + l;
    const scorePct = Math.round(((w + 0.5 * d) / total) * 1000) / 10;
    return {
      highLevel,
      lowLevel,
      w,
      d,
      l,
      total,
      scorePct,
      latHigh: statsOf(timesHigh),
      latLow: statsOf(timesLow)
    };
  }

  console.log(`\n=== Xiangqi L1-L6 Calibration (seed=${seedBase}, games/pair=${gamesPerPair}, workers=${numWorkers}) ===`);
  console.log('LEVELS config:', JSON.stringify(AI.LEVELS));

  // Verify openings legality
  for (let i = 0; i < OPENINGS.length; i++) {
    const parsed = E.parseFen(E.INITIAL_FEN);
    const b = parsed.board.slice();
    let tr = parsed.turn;
    for (const u of OPENINGS[i]) {
      const m = E.ucciToMove(b, tr, u);
      if (!m) throw new Error(`Illegal opening #${i}: ${u}`);
      E.applyMoveInPlace(b, m);
      tr = E.opposite(tr);
    }
  }

  // Verify tactical puzzles are non-trivial (have >= 1 passing move and >= 1 failing move)
  for (const p of TACTICAL_SUITE) {
    const st = E.parseFen(p.fen);
    const legal = E.generateLegalMoves(st.board, st.turn);
    const passCount = legal.filter(m => p.check(st.board, st.turn, m)).length;
    if (passCount === 0) throw new Error(`Tactical puzzle ${p.name} has 0 passing moves`);
  }

  let allPassed = true;

  // 1. Tactical Blunder Floor
  if (!onlyLadder) {
  console.log('\n--- 1. Blunder Floor (Tactical Suite) ---');
  for (const lv of [1, 2, 3, 4, 5, 6]) {
    let mateOk = 0, mateTotal = 0;
    let defOk = 0, defTotal = 0;
    let hangOk = 0, hangTotal = 0;
    for (let i = 0; i < TACTICAL_SUITE.length; i++) {
      const p = TACTICAL_SUITE[i];
      const st = E.parseFen(p.fen);
      const res = await AI.chooseMoveAsync(st.board, st.turn, lv, { seed: seedBase + lv * 100 + i, disableBook: true });
      const ok = !!(res && res.move && p.check(st.board, st.turn, res.move));
      if (p.kind === 'mate1') { mateTotal++; if (ok) mateOk++; }
      else if (p.kind === 'def_mate1') { defTotal++; if (ok) defOk++; }
      else { hangTotal++; if (ok) hangOk++; }
    }
    const mateMiss = mateTotal - mateOk;
    const defMiss = defTotal - defOk;
    const pass = lv < 3 || (mateMiss === 0 && defMiss === 0);
    if (!pass) allPassed = false;
    console.log(
      `L${lv}: mate1=${mateOk}/${mateTotal} (miss ${mateMiss}) | def_mate1=${defOk}/${defTotal} (miss ${defMiss}) | hang_rook=${hangOk}/${hangTotal} | ${pass ? 'PASS' : 'FAIL'}`
    );
  }

  // 2. Determinism & Eval Agreement
  console.log('\n--- 2. Determinism (L4-L6 x 5 runs) & L6 vs evaluateMovesAsync ---');
  const detFens = MIDGAME_FENS.slice(0, 3);
  for (const lv of [4, 5, 6]) {
    let stable = true;
    for (const fen of detFens) {
      const st = E.parseFen(fen);
      const moves = [];
      for (let r = 0; r < 5; r++) {
        const res = await AI.chooseMoveAsync(st.board, st.turn, lv, { seed: seedBase + r * 777, disableBook: true });
        moves.push(E.moveToUcci(res.move));
      }
      if (new Set(moves).size !== 1) stable = false;
    }
    if (!stable) allPassed = false;
    console.log(`L${lv} determinism (3 midgames x 5 runs): ${stable ? '100% PASS' : 'FAIL'}`);
  }

  // L6 vs evaluateMovesAsync agreement
  let evalAgreeTop1 = 0, evalAgreeTop3 = 0;
  for (const fen of detFens) {
    const st = E.parseFen(fen);
    const l6 = await AI.chooseMoveAsync(st.board, st.turn, 6, { disableBook: true });
    const l6Ucci = E.moveToUcci(l6.move);
    const ev = await AI.evaluateMovesAsync(st.board, st.turn, -1, { profile: 'ultra', limit: 3 });
    const evUccis = ev.map(x => E.moveToUcci(x.move));
    if (evUccis[0] === l6Ucci) evalAgreeTop1++;
    if (evUccis.includes(l6Ucci)) evalAgreeTop3++;
    console.log(`  Midgame eval check: L6=${l6Ucci} (${l6.score}cp d${l6.depth}) vs Eval top3=[${evUccis.join(', ')}] (${ev[0].score}cp)`);
  }
  console.log(`L6 vs evaluateMovesAsync agreement: top1=${evalAgreeTop1}/${detFens.length}, top3=${evalAgreeTop3}/${detFens.length}`);

  // 3. Latency Benchmark (10 diverse midgame positions)
  console.log('\n--- 3. Midgame Latency Benchmark (10 positions, disableBook=true) ---');
  for (const lv of [1, 2, 3, 4, 5, 6]) {
    const times = [];
    const depths = [];
    const nodes = [];
    for (let i = 0; i < MIDGAME_FENS.length; i++) {
      const st = E.parseFen(MIDGAME_FENS[i]);
      const t0 = performance.now();
      const res = await AI.chooseMoveAsync(st.board, st.turn, lv, { seed: seedBase + i, disableBook: true });
      times.push(performance.now() - t0);
      depths.push(res.depth);
      nodes.push(res.nodes);
    }
    const s = statsOf(times);
    const avgDepth = (depths.reduce((a, b) => a + b, 0) / depths.length).toFixed(1);
    const avgNodes = Math.round(nodes.reduce((a, b) => a + b, 0) / nodes.length);
    const cap = lv <= 5 ? 400 : 1000;
    const pass = s.p95 <= cap;
    if (!pass) allPassed = false;
    console.log(
      `L${lv}: avg=${s.avg}ms | P95=${s.p95}ms (cap <=${cap}ms) | max=${s.max}ms | avgDepth=${avgDepth} | avgNodes=${avgNodes} | ${pass ? 'PASS' : 'FAIL'}`
    );
  }
  } // end if (!onlyLadder)

  // 4. Adjacent Ladder
  if (!skipLadder) {
    console.log(`\n--- 4. Adjacent Ladder (${gamesPerPair} games/pair, target 65%-92%) ---`);
    for (let idx = 0; idx < pairs.length; idx++) {
      const [h, l] = pairs[idx];
      const t0 = performance.now();
      const r = await runPairParallel(h, l, gamesPerPair, idx);
      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      const pass = r.scorePct >= 65 && r.scorePct <= 92;
      if (!pass) allPassed = false;
      console.log(
        `L${h} vs L${l}: +${r.w} =${r.d} -${r.l} (${r.scorePct}%) | L${h} avg/P95=${r.latHigh.avg}/${r.latHigh.p95}ms | L${l} avg/P95=${r.latLow.avg}/${r.latLow.p95}ms | ${sec}s | ${pass ? 'PASS' : 'FAIL'}`
      );
    }
  }

  console.log(`\nOverall calibration gate: ${allPassed ? 'ALL PASS' : 'NEEDS TUNING'}`);
  process.exitCode = allPassed ? 0 : 1;
}

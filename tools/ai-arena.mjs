#!/usr/bin/env node
'use strict';

// Headless Automated Self-Play Arena for Xiangqi AI.
// Plays fixed opening suites with Red/Black color swaps and fixed seeds.
// Computes W/D/L, Score %, Relative Elo + 95% CI, Major Blunder Rate,
// Avg / P95 / P99 move latency, Avg nodes, and Peak Heap MB.
//
// Usage:
//   node tools/ai-arena.mjs --a candidate --b baseline --level 4 --suite val
//   node tools/ai-arena.mjs --a candidate --b greedy --level 3 --suite train
//   node tools/ai-arena.mjs --a candidate --b random --level 3 --suite train

import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
globalThis.XiangqiEngine = E;

// Train vs Validation opening suites (strictly separated to prevent overfitting)
export const TRAIN_OPENINGS = [
  { name: 'std_zhongpao', moves: ['h2e2', 'h9g7'] },
  { name: 'std_shunpao', moves: ['h2e2', 'h7e7'] },
  { name: 'std_xianren', moves: ['g3g4', 'b7c7'] },
  { name: 'std_feixiang', moves: ['c0e2', 'h7e7'] },
  { name: 'std_qima', moves: ['h0g2', 'g6g5'] },
  { name: 'std_zuozhongpao', moves: ['b2e2', 'b9c7'] }
];

export const VAL_OPENINGS = [
  { name: 'val_fangongma', moves: ['h2e2', 'b9c7', 'h0g2', 'h7f7'] },
  { name: 'val_duibing', moves: ['c3c4', 'c6c5', 'b0c2', 'b9c7'] },
  { name: 'val_guogongpao', moves: ['h2d2', 'h9g7', 'h0g2', 'i9h9'] },
  { name: 'val_shijiaopao', moves: ['b2d2', 'h7e7', 'b0c2', 'h9g7'] },
  { name: 'val_zhongpao_bing', moves: ['h2e2', 'h9g7', 'h0g2', 'i9h9', 'i0h0', 'c6c5'] },
  { name: 'val_feixiang_jinzu', moves: ['g0e2', 'c6c5', 'b0c2', 'b9c7'] }
];

function makeSeededRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// Built-in baseline opponents: Random & Greedy-Material
const RandomEngine = {
  async chooseMoveAsync(board, side, _level, options = {}) {
    const legal = E.generateLegalMoves(board, side);
    if (!legal.length) return null;
    const rng = makeSeededRng(options.seed || 1);
    const move = legal[Math.floor(rng() * legal.length)];
    return { move, score: 0, depth: 1, nodes: 1, elapsedMs: 0 };
  }
};

const MAT_VAL = { K: 10000, R: 900, C: 450, N: 400, A: 200, B: 200, P: 100 };
const GreedyEngine = {
  async chooseMoveAsync(board, side, _level, options = {}) {
    const legal = E.generateLegalMoves(board, side);
    if (!legal.length) return null;
    const rng = makeSeededRng(options.seed || 1);
    let bestScore = -Infinity;
    let best = legal[0];
    for (const m of legal) {
      let sc = m.captured ? MAT_VAL[m.captured.toUpperCase()] : 0;
      // Avoid hanging own piece immediately to a cheaper piece
      const cap = E.applyMoveInPlace(board, m);
      const replies = E.generateLegalMoves(board, E.opposite(side), true);
      let maxLoss = 0;
      for (const r of replies) {
        if (r.to === m.to) maxLoss = Math.max(maxLoss, MAT_VAL[m.piece.toUpperCase()]);
      }
      E.undoMoveInPlace(board, m, cap);
      sc = sc - maxLoss * 0.9 + (rng() * 5);
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    return { move: best, score: bestScore, depth: 1, nodes: legal.length, elapsedMs: 0 };
  }
};

export function loadArenaEngine(name) {
  if (name === 'random') return RandomEngine;
  if (name === 'greedy') return GreedyEngine;
  const path = name === 'baseline' ? './ai-baseline.js' : '../ai.js';
  delete require.cache[require.resolve(path)];
  return require(path);
}

// Quick tactical blunder detector: checks if a move loses >= 350 cp immediately to an opponent capture
// when another legal move did not.
function isMajorBlunder(board, side, chosenMove) {
  const opp = E.opposite(side);
  const netCaptureLoss = m => {
    const gain = m.captured ? MAT_VAL[m.captured.toUpperCase()] : 0;
    const b = board.slice();
    E.applyMoveInPlace(b, m);
    const replies = E.generateLegalMoves(b, opp);
    if (replies.length === 0) return -10000; // checkmate!
    let worst = 0;
    for (const r of replies) {
      if (r.captured) {
        const cap2 = E.applyMoveInPlace(b, r);
        const recaps = E.generateLegalMoves(b, side, true).filter(x => x.to === r.to);
        E.undoMoveInPlace(b, r, cap2);
        const oppGain = MAT_VAL[r.captured.toUpperCase()] - (recaps.length ? MAT_VAL[r.piece.toUpperCase()] * 0.85 : 0);
        if (oppGain > worst) worst = oppGain;
      }
    }
    return worst - gain;
  };
  const chosenLoss = netCaptureLoss(chosenMove);
  if (chosenLoss < 350) return false;
  // Check if a safer legal move existed
  const legal = E.generateLegalMoves(board, side);
  for (const m of legal) {
    if (m.from === chosenMove.from && m.to === chosenMove.to) continue;
    if (netCaptureLoss(m) < chosenLoss - 300) return true;
  }
  return false;
}

export function computeElo(wins, draws, losses) {
  const n = wins + draws + losses;
  if (n === 0) return { scorePct: 50, elo: 0, ci95: 0 };
  const s = (wins + 0.5 * draws) / n;
  const clamped = Math.max(0.005, Math.min(0.995, s));
  const elo = -400 * Math.log10(1 / clamped - 1);
  // Variance of trinomial outcome (1, 0.5, 0)
  const wP = wins / n, dP = draws / n, lP = losses / n;
  const variance = wP * (1 - s) ** 2 + dP * (0.5 - s) ** 2 + lP * (0 - s) ** 2;
  const se = Math.sqrt(variance / n);
  const sLo = Math.max(0.005, s - 1.96 * se);
  const sHi = Math.min(0.995, s + 1.96 * se);
  const eloLo = -400 * Math.log10(1 / sLo - 1);
  const eloHi = -400 * Math.log10(1 / sHi - 1);
  const ci95 = Number.isFinite(eloHi - eloLo) ? Math.round((eloHi - eloLo) / 2) : 0;
  return {
    scorePct: Math.round(s * 1000) / 10,
    elo: Math.round(elo),
    ci95
  };
}

export async function runArena({
  engineA,
  engineB,
  paramsA = null,
  paramsB = null,
  level = 4,
  maxNodes = 22000,
  timeMs = 1500,
  openings = VAL_OPENINGS,
  maxPlies = 130,
  seedBase = 1000
}) {
  let winsA = 0, draws = 0, lossesA = 0;
  const timesA = [], timesB = [];
  let nodesA = 0, movesA = 0, blundersA = 0;
  let nodesB = 0, movesB = 0, blundersB = 0;
  let peakHeapMb = 0;

  let gameIdx = 0;
  for (const op of openings) {
    for (const aIsRed of [true, false]) {
      gameIdx++;
      const parsed = E.parseFen(E.INITIAL_FEN);
      const board = parsed.board.slice();
      let turn = parsed.turn;
      let halfmove = 0;
      const historyKeys = [E.positionKey(board, turn)];

      for (const u of op.moves) {
        const m = E.ucciToMove(board, turn, u);
        if (!m) break;
        const cap = E.applyMoveInPlace(board, m);
        halfmove = cap ? 0 : halfmove + 1;
        turn = E.opposite(turn);
        historyKeys.push(E.positionKey(board, turn));
      }

      let outcome = null; // 'A' | 'B' | 'D'
      for (let ply = 0; ply < maxPlies; ply++) {
        const st = E.getGameStatus(board, turn, halfmove, historyKeys);
        if (st.over) {
          if (st.winner === null) outcome = 'D';
          else outcome = ((st.winner === 'w') === aIsRed) ? 'A' : 'B';
          break;
        }
        const isATurn = (turn === 'w') === aIsRed;
        const eng = isATurn ? engineA : engineB;
        const params = isATurn ? paramsA : paramsB;
        const histMap = new Map();
        for (const k of historyKeys) histMap.set(k, (histMap.get(k) || 0) + 1);

        const t0 = performance.now();
        const res = await eng.chooseMoveAsync(board, turn, level, {
          timeMs,
          maxNodes,
          seed: seedBase + gameIdx * 1000 + ply,
          historyCounts: histMap,
          params: params || undefined,
          disableBook: true
        });
        const dt = performance.now() - t0;

        if (!res || !res.move) {
          outcome = isATurn ? 'B' : 'A';
          break;
        }
        const bl = isMajorBlunder(board, turn, res.move);
        if (isATurn) {
          timesA.push(dt);
          nodesA += res.nodes || 0;
          movesA++;
          if (bl) blundersA++;
        } else {
          timesB.push(dt);
          nodesB += res.nodes || 0;
          movesB++;
          if (bl) blundersB++;
        }

        const cap = E.applyMoveInPlace(board, res.move);
        halfmove = cap ? 0 : halfmove + 1;
        turn = E.opposite(turn);
        historyKeys.push(E.positionKey(board, turn));
      }
      if (!outcome) {
        // Adjudicate long games by clear material advantage (>= 450 cp) else draw
        let matDiff = 0;
        for (let sq = 0; sq < 90; sq++) {
          const p = board[sq];
          if (!p) continue;
          const v = MAT_VAL[p.toUpperCase()] || 0;
          matDiff += E.isRed(p) ? v : -v;
        }
        if (Math.abs(matDiff) >= 450) {
          const redWins = matDiff > 0;
          outcome = (redWins === aIsRed) ? 'A' : 'B';
        } else {
          outcome = 'D';
        }
      }

      if (outcome === 'A') winsA++;
      else if (outcome === 'B') lossesA++;
      else draws++;

      const heapMb = process.memoryUsage().heapUsed / (1024 * 1024);
      if (heapMb > peakHeapMb) peakHeapMb = heapMb;
    }
  }

  const statsOf = arr => {
    if (!arr.length) return { avg: 0, p95: 0, p99: 0 };
    const s = arr.slice().sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return {
      avg: Math.round(avg * 10) / 10,
      p95: Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] * 10) / 10,
      p99: Math.round(s[Math.min(s.length - 1, Math.floor(s.length * 0.99))] * 10) / 10
    };
  };

  const eloStats = computeElo(winsA, draws, lossesA);
  return {
    games: winsA + draws + lossesA,
    winsA,
    draws,
    lossesA,
    ...eloStats,
    blunderRateA: Math.round((blundersA / Math.max(1, movesA)) * 1000) / 10,
    blunderRateB: Math.round((blundersB / Math.max(1, movesB)) * 1000) / 10,
    avgNodesA: Math.round(nodesA / Math.max(1, movesA)),
    avgNodesB: Math.round(nodesB / Math.max(1, movesB)),
    latencyA: statsOf(timesA),
    latencyB: statsOf(timesB),
    peakHeapMb: Math.round(peakHeapMb * 10) / 10
  };
}

// CLI entrypoint
if (process.argv[1] && process.argv[1].endsWith('ai-arena.mjs')) {
  const args = process.argv.slice(2);
  const getArg = (name, def) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const nameA = getArg('--a', 'candidate');
  const nameB = getArg('--b', 'baseline');
  const level = Number(getArg('--level', '4'));
  const maxNodes = Number(getArg('--nodes', '22000'));
  const timeMs = Number(getArg('--time', '1500'));
  const suiteName = getArg('--suite', 'val');
  const asJson = args.includes('--json');

  const openings = suiteName === 'train' ? TRAIN_OPENINGS : (suiteName === 'all' ? [...TRAIN_OPENINGS, ...VAL_OPENINGS] : VAL_OPENINGS);
  const res = await runArena({
    engineA: loadArenaEngine(nameA),
    engineB: loadArenaEngine(nameB),
    level,
    maxNodes,
    timeMs,
    openings
  });

  if (asJson) {
    console.log(JSON.stringify({ a: nameA, b: nameB, level, maxNodes, suite: suiteName, ...res }, null, 2));
  } else {
    console.log(`\n=== Xiangqi Arena: ${nameA} vs ${nameB} (L${level}, ${maxNodes} nodes, ${suiteName} suite) ===`);
    console.log(`Record (A): +${res.winsA} =${res.draws} -${res.lossesA} (${res.scorePct}%) | Elo: ${res.elo >= 0 ? '+' : ''}${res.elo} ± ${res.ci95}`);
    console.log(`Blunder rate: A ${res.blunderRateA}% vs B ${res.blunderRateB}%`);
    console.log(`Latency A: avg ${res.latencyA.avg}ms | P95 ${res.latencyA.p95}ms | P99 ${res.latencyA.p99}ms | nodes ${res.avgNodesA}`);
    console.log(`Latency B: avg ${res.latencyB.avg}ms | P95 ${res.latencyB.p95}ms | P99 ${res.latencyB.p99}ms | nodes ${res.avgNodesB}`);
    console.log(`Peak Heap: ${res.peakHeapMb} MB`);
  }
}

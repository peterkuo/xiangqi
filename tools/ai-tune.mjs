#!/usr/bin/env node
'use strict';

// Automated Local Parameter Tuner for Xiangqi AI (Staged SPSA + Holdout Validation + Checkpointing).
// Runs 100% locally on CPU with zero LLM calls.
//
// Usage:
//   node tools/ai-tune.mjs --rounds 12 --nodes 8000
//   node tools/ai-tune.mjs --resume

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runArena, loadArenaEngine, TRAIN_OPENINGS, VAL_OPENINGS } from './ai-arena.mjs';
import { runBenchmark } from './ai-bench.mjs';

const require = createRequire(import.meta.url);
const CandidateAI = loadArenaEngine('candidate');
const BaselineAI = loadArenaEngine('baseline');

const CHECKPOINT_PATH = new URL('./ai-tune-checkpoint.json', import.meta.url);

// Parameter bounds & step sizes
const PARAM_SPEC = {
  valR:               { min: 840,  max: 1020, step: 25,  round: 1 },
  valC:               { min: 410,  max: 520,  step: 20,  round: 1 },
  valN:               { min: 360,  max: 470,  step: 20,  round: 1 },
  valA:               { min: 165,  max: 245,  step: 15,  round: 1 },
  valB:               { min: 165,  max: 245,  step: 15,  round: 1 },
  pstScale:           { min: 0.7,  max: 1.4,  step: 0.12, round: 0.01 },
  defSynergy:         { min: 0,    max: 60,   step: 10,  round: 1 },
  noAdvisorPen:       { min: 10,   max: 70,   step: 10,  round: 1 },
  endgameKnight:      { min: 0,    max: 40,   step: 8,   round: 1 },
  endgameCannon:      { min: -35,  max: 5,    step: 8,   round: 1 },
  crossedPawnBonus:   { min: 0,    max: 35,   step: 8,   round: 1 },
  centralCannonBonus: { min: 0,    max: 30,   step: 8,   round: 1 },
  rookRankBonus:      { min: 0,    max: 30,   step: 8,   round: 1 }
};

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function clampParam(key, val) {
  const sp = PARAM_SPEC[key];
  const clamped = Math.max(sp.min, Math.min(sp.max, val));
  return sp.round < 1
    ? Math.round(clamped / sp.round) * sp.round
    : Math.round(clamped);
}

function perturbParams(base, rng, scale = 1.0) {
  const next = { ...base };
  const keys = Object.keys(PARAM_SPEC);
  // SPSA-style simultaneous perturbation of 4-6 parameters per trial for fast exploration
  const count = 4 + Math.floor(rng() * 3);
  const shuffled = keys.slice().sort(() => rng() - 0.5).slice(0, count);
  for (const k of shuffled) {
    const dir = rng() < 0.5 ? -1 : 1;
    next[k] = clampParam(k, base[k] + dir * PARAM_SPEC[k].step * scale);
  }
  return next;
}

function saveCheckpoint(state) {
  writeFileSync(CHECKPOINT_PATH, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (name, def) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : def;
  };
  const rounds = Number(getArg('--rounds', '8'));
  const stage1Nodes = Number(getArg('--nodes', '6500'));
  const maxMinutes = Number(getArg('--max-minutes', '4'));
  const resume = args.includes('--resume');

  const startMs = Date.now();
  const deadlineMs = startMs + maxMinutes * 60 * 1000;

  let state = {
    startedAt: new Date().toISOString(),
    round: 0,
    bestParams: { ...CandidateAI.DEFAULT_PARAMS },
    bestValReport: null,
    history: []
  };

  if (resume && existsSync(CHECKPOINT_PATH)) {
    try {
      state = JSON.parse(readFileSync(CHECKPOINT_PATH, 'utf8'));
      console.log(`Resumed checkpoint at round ${state.round}`);
    } catch {}
  }

  // Verify default params pass tactics first
  const baseBench = await runBenchmark(CandidateAI, { level: 4, params: state.bestParams });
  console.log(`Initial Tactics (L4): ${baseBench.passed}/${baseBench.total} (${baseBench.passRate}%)`);

  const rng = makeRng(20261224 + state.round * 97);
  let acceptedCount = 0;

  for (let r = state.round + 1; r <= state.round + rounds; r++) {
    if (Date.now() >= deadlineMs) {
      console.log(`Time budget (${maxMinutes} min) reached; stopping cleanly.`);
      break;
    }
    const scale = r <= 4 ? 1.0 : 0.65;
    const trialParams = perturbParams(state.bestParams, rng, scale);

    // Stage 1: Fast Train Screen (6 games = 3 train openings x 2 colors)
    const s1 = await runArena({
      engineA: CandidateAI,
      engineB: CandidateAI,
      paramsA: trialParams,
      paramsB: state.bestParams,
      level: 4,
      maxNodes: stage1Nodes,
      timeMs: 800,
      openings: TRAIN_OPENINGS.slice(0, 3),
      maxPlies: 110,
      seedBase: 5000 + r * 31
    });

    const entry = {
      round: r,
      stage1: { w: s1.winsA, d: s1.draws, l: s1.lossesA, scorePct: s1.scorePct, elo: s1.elo, blunderA: s1.blunderRateA, blunderB: s1.blunderRateB },
      accepted: false
    };
    console.log(`[Round ${r}] Stage 1 (6g @ ${stage1Nodes}n): +${s1.winsA} =${s1.draws} -${s1.lossesA} (${s1.scorePct}%, Elo ${s1.elo >= 0 ? '+' : ''}${s1.elo}, blunder ${s1.blunderRateA}% vs ${s1.blunderRateB}%)`);

    if (s1.scorePct >= 58 && s1.blunderRateA <= s1.blunderRateB + 0.5) {
      // Stage 2: Full Train Confirmation (12 games @ 2x nodes) + Tactical Gate
      const bench = await runBenchmark(CandidateAI, { level: 4, params: trialParams });
      const tacticsOk = bench.passed >= baseBench.passed && bench.timeoutOk && bench.determinismOk;
      if (!tacticsOk) {
        console.log(`  -> Rejected at Tactical Gate (${bench.passed}/${bench.total})`);
        entry.rejectedAt = 'tactics';
      } else {
        const s2 = await runArena({
          engineA: CandidateAI,
          engineB: CandidateAI,
          paramsA: trialParams,
          paramsB: state.bestParams,
          level: 4,
          maxNodes: Math.round(stage1Nodes * 2),
          timeMs: 1200,
          openings: TRAIN_OPENINGS,
          maxPlies: 120,
          seedBase: 9000 + r * 53
        });
        entry.stage2 = { w: s2.winsA, d: s2.draws, l: s2.lossesA, scorePct: s2.scorePct, elo: s2.elo, blunderA: s2.blunderRateA, blunderB: s2.blunderRateB };
        console.log(`  -> Stage 2 (12g): +${s2.winsA} =${s2.draws} -${s2.lossesA} (${s2.scorePct}%, Elo ${s2.elo >= 0 ? '+' : ''}${s2.elo}, blunder ${s2.blunderRateA}% vs ${s2.blunderRateB}%)`);

        if (s2.scorePct >= 54 && s2.blunderRateA <= s2.blunderRateB + 0.4) {
          state.bestParams = trialParams;
          acceptedCount++;
          entry.accepted = true;
          console.log(`  -> ACCEPTED new best params!`, JSON.stringify(trialParams));
        } else {
          entry.rejectedAt = 'stage2';
        }
      }
    } else {
      entry.rejectedAt = 'stage1';
    }

    state.round = r;
    state.history.push(entry);
    saveCheckpoint(state);
  }

  // Stage 3: Independent Holdout Validation (bestParams vs untouched Baseline on VAL_OPENINGS, equal time budget)
  console.log('\n=== Stage 3: Independent Holdout Validation (Best Candidate vs Baseline, VAL suite) ===');
  const valRes = await runArena({
    engineA: CandidateAI,
    engineB: BaselineAI,
    paramsA: state.bestParams,
    level: 4,
    maxNodes: 70000,
    timeMs: 300,
    openings: VAL_OPENINGS,
    maxPlies: 120,
    seedBase: 30000
  });
  state.bestValReport = valRes;
  saveCheckpoint(state);

  console.log(`Validation (12g vs Baseline): +${valRes.winsA} =${valRes.draws} -${valRes.lossesA} (${valRes.scorePct}%) | Elo: ${valRes.elo >= 0 ? '+' : ''}${valRes.elo} ± ${valRes.ci95}`);
  console.log(`Blunder rate: Candidate ${valRes.blunderRateA}% vs Baseline ${valRes.blunderRateB}%`);
  console.log(`Latency: avg ${valRes.latencyA.avg}ms | P95 ${valRes.latencyA.p95}ms | P99 ${valRes.latencyA.p99}ms | Peak Heap ${valRes.peakHeapMb}MB`);
  console.log(`Accepted ${acceptedCount} improvements. Best params saved to tools/ai-tune-checkpoint.json`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

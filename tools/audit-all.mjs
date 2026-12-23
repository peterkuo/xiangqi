#!/usr/bin/env node
'use strict';

// One-command Final Pre-release Audit Runner for Xiangqi.
// Runs:
//   1. Rebuild offline.html
//   2. Core rule, PWA, offline, and regression tests (verify.mjs + xiangqi.test.mjs)
//   3. Mutation testing (audit-mutation.mjs)
//   4. Tactical AI benchmark + 5ms timeout + fixed-seed determinism (ai-bench.mjs)
//   5. Differential, metamorphic, boundary, and headless self-play engine audit (audit-engine.mjs)
//
// Usage:
//   node tools/audit-all.mjs                 # standard pre-release audit (20,000 games)
//   node tools/audit-all.mjs --full          # full 100,000-game stress audit

import { spawnSync } from 'node:child_process';

const full = process.argv.includes('--full');
const seedArg = process.argv.find(a => a.startsWith('--seed='));
const seed = seedArg ? seedArg.split('=')[1] : '3003';
const games = full ? '100000' : '20000';
const diff = full ? '15000' : '5000';
const meta = full ? '5000' : '2000';

const steps = [
  ['Rebuild offline.html', ['tools/offline.mjs']],
  ['Core & Regression Tests (27 tests)', ['--test', 'tools/verify.mjs', 'tests/xiangqi.test.mjs']],
  ['Mutation Testing (10 mutants)', ['tools/audit-mutation.mjs']],
  ['AI Tactical & Determinism Benchmark (L2)', ['tools/ai-bench.mjs', '--engine', 'candidate', '--level', '2']],
  ['AI Tactical & Determinism Benchmark (L4)', ['tools/ai-bench.mjs', '--engine', 'candidate', '--level', '4']],
  [`Engine Audit (${games} games, seed=${seed})`, ['tools/audit-engine.mjs', '--seed', seed, '--games', games, '--diff', diff, '--meta', meta]]
];

for (const [label, args] of steps) {
  console.log(`\n>>> ${label}`);
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`\nFAILED at step: ${label} (exit ${r.status})`);
    process.exit(r.status || 1);
  }
}
console.log('\nALL PRE-RELEASE AUDIT CHECKS PASSED.');

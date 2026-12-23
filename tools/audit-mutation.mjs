#!/usr/bin/env node
'use strict';

// Mutation Testing for XiangqiEngine (engine.js).
// Injects targeted rule-breaking mutations into an in-memory copy of engine.js
// and verifies that our test suite kills 100% of mutants (proving tests actually detect real bugs!).
//
// Usage:
//   node tools/audit-mutation.mjs

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('../engine.js', import.meta.url), 'utf8');

function loadMutated(mutatedSrc) {
  const mod = { exports: {} };
  runInNewContext(mutatedSrc, { module: mod, exports: mod.exports, Math, Number, String, Array, Object, RegExp, Date });
  return mod.exports;
}

// Fast killer suite exercising every core rule
function runKillerSuite(E) {
  // 1. Standard opening move count (44)
  const p0 = E.parseFen(E.INITIAL_FEN);
  if (E.generateLegalMoves(p0.board, 'w').length !== 44) return 'opening_count';

  // 2. Flying general forbidden
  const pFly = E.parseFen('4k4/9/9/9/4R4/9/9/9/9/4K4 w - - 0 1');
  if (E.generateLegalMoves(pFly.board, 'w').some(m => m.piece === 'R' && E.colOf(m.to) !== 4)) return 'flying_general';

  // 3. Horse leg blocking
  const pHorse = E.parseFen('3k5/9/9/9/9/4P4/4N4/9/9/4K4 w - - 0 1');
  const hm = E.generateLegalMoves(pHorse.board, 'w').filter(m => m.piece === 'N');
  if (hm.some(m => E.rowOf(m.to) === 4)) return 'horse_leg';

  // 4. Elephant eye blocking & river crossing
  const pEle = E.parseFen('3k5/9/9/9/9/4B4/3P5/9/9/4K4 w - - 0 1');
  const em = E.generateLegalMoves(pEle.board, 'w').filter(m => m.piece === 'B');
  if (em.some(m => E.rowOf(m.to) < 5)) return 'elephant_river';
  if (em.some(m => E.rowOf(m.to) === 7 && E.colOf(m.to) === 2)) return 'elephant_eye';

  // 5. Cannon capture requires exactly 1 screen
  const pCan = E.parseFen('3k5/9/4r4/9/4p4/9/4C4/9/9/4K4 w - - 0 1');
  const cm = E.generateLegalMoves(pCan.board, 'w').filter(m => m.piece === 'C');
  if (!cm.some(m => m.to === E.sqOf(2, 4) && m.captured === 'r')) return 'cannon_capture_1screen';
  if (cm.some(m => m.to === E.sqOf(4, 4))) return 'cannon_capture_0screen';

  // 6. Stalemate is a loss (winner = opponent)
  const pStale = E.parseFen('3k5/R8/9/9/9/9/9/9/4R4/4K4 b - - 0 1');
  const st = E.getGameStatus(pStale.board, 'b', 0, []);
  if (!st.over || st.winner !== 'w' || st.reason !== 'stalemate') return 'stalemate_loss';

  // 7. Palace bounds for Advisor
  const pAdv = E.parseFen('3k5/9/9/9/9/9/9/3A5/9/4K4 w - - 0 1');
  const am = E.generateLegalMoves(pAdv.board, 'w').filter(m => m.piece === 'A');
  if (am.some(m => !E.inPalace(E.rowOf(m.to), E.colOf(m.to), 'w'))) return 'palace_bounds';

  // 8. Pawn cannot move sideways before river
  const pPawn = E.parseFen('3k5/9/9/9/9/9/4P4/9/9/4K4 w - - 0 1');
  const pm = E.generateLegalMoves(pPawn.board, 'w').filter(m => m.piece === 'P');
  if (pm.some(m => E.colOf(m.to) !== 4)) return 'pawn_pre_river';

  // 9. 120-ply draw rule
  const s120 = E.getGameStatus(p0.board, 'w', 120, []);
  if (!s120.over || s120.reason !== 'fiftyMove') return 'halfmove_120';

  // 10. 3-fold repetition draw
  const k0 = E.positionKey(p0.board, 'w');
  const sRep = E.getGameStatus(p0.board, 'w', 0, [k0, k0, k0]);
  if (!sRep.over || sRep.reason !== 'repetition') return 'repetition_3';

  return null; // Mutant SURVIVED!
}

const MUTANTS = [
  {
    name: 'break_flying_general',
    find: 'if (p === oppR || (p === oppK && dc === 0)) return true;',
    replace: 'if (p === oppR) return true;'
  },
  {
    name: 'break_horse_leg',
    find: 'if (inBoard(nr, nc) && !board[sqOf(r + lr, c + lc)]) push(nr, nc);',
    replace: 'if (inBoard(nr, nc)) push(nr, nc);'
  },
  {
    name: 'break_elephant_eye',
    find: 'if (!board[sqOf(r + dr / 2, c + dc / 2)]) push(nr, nc);',
    replace: 'push(nr, nc);'
  },
  {
    name: 'break_elephant_river',
    find: 'if (side === \'w\' && nr < 5) continue;',
    replace: 'if (false && side === \'w\' && nr < 5) continue;'
  },
  {
    name: 'break_cannon_screen',
    find: 'if (!jumped) {',
    replace: 'if (false && !jumped) {'
  },
  {
    name: 'break_stalemate_winner',
    find: 'winner: opposite(turn),',
    replace: 'winner: inCheck ? opposite(turn) : null,'
  },
  {
    name: 'break_palace_bounds',
    find: 'if (inPalace(nr, nc, side)) push(nr, nc);',
    replace: 'if (inBoard(nr, nc)) push(nr, nc);'
  },
  {
    name: 'break_pawn_river',
    find: 'const crossed = side === \'w\' ? r <= 4 : r >= 5;',
    replace: 'const crossed = true;'
  },
  {
    name: 'break_halfmove_120',
    find: 'if (halfmove >= 120) {',
    replace: 'if (halfmove >= 200) {'
  },
  {
    name: 'break_repetition_3',
    find: 'if (count >= 3) return { over: true, winner: null, reason: \'repetition\', inCheck };',
    replace: 'if (count >= 5) return { over: true, winner: null, reason: \'repetition\', inCheck };'
  }
];

// Verify unmutated engine passes 100%
const cleanE = loadMutated(src);
const cleanFail = runKillerSuite(cleanE);
if (cleanFail) {
  console.error('Clean engine failed killer suite:', cleanFail);
  process.exit(1);
}

let killed = 0;
for (const m of MUTANTS) {
  if (!src.includes(m.find)) {
    console.error('Mutant target not found:', m.name);
    process.exit(1);
  }
  const mSrc = src.replace(m.find, m.replace);
  let reason = null;
  try {
    const mE = loadMutated(mSrc);
    reason = runKillerSuite(mE);
  } catch (err) {
    reason = 'exception:' + err.message;
  }
  if (reason) {
    killed++;
    console.log(`  [KILLED]   ${m.name.padEnd(24)} -> caught by ${reason}`);
  } else {
    console.log(`  [SURVIVED] ${m.name}`);
  }
}

const score = Math.round((killed / MUTANTS.length) * 1000) / 10;
console.log(`\nMutation Score: ${killed}/${MUTANTS.length} (${score}%)`);
if (killed < MUTANTS.length) process.exit(1);

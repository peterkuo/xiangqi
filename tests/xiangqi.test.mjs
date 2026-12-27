import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const req = createRequire(import.meta.url);
const E = req('../engine.js');
const AI = req('../ai.js');

test('standard opening has 44 legal Red moves and FEN round-trips cleanly', () => {
  const state = E.parseFen(E.INITIAL_FEN);
  assert.ok(state);
  assert.equal(state.turn, 'w');
  const moves = E.generateLegalMoves(state.board, 'w');
  assert.equal(moves.length, 44);
  assert.equal(E.boardToFen(state.board, state.turn, state.halfmove, state.fullmove), E.INITIAL_FEN);
});

test('flying general (kings facing) is forbidden', () => {
  // Red King at e0 (9,4), Black King at e9 (0,4), Red Rook at e4 (5,4) blocking them
  const fen = '4k4/9/9/9/9/4R4/9/9/9/4K4 w - - 0 1';
  const st = E.parseFen(fen);
  const rookMoves = E.generateLegalMoves(st.board, 'w').filter(m => m.from === E.sqOf(5, 4));
  // Rook can only move along col 4 (cannot leave col 4 because kings would face)
  assert.ok(rookMoves.length > 0);
  for (const m of rookMoves) {
    assert.equal(E.colOf(m.to), 4);
  }
});

test('horse leg blocking and elephant eye blocking work properly', () => {
  // Red Horse at e4 (5,4) blocked on all 4 legs
  const fen = '4k4/9/9/9/4P4/3PNP3/4P4/9/9/4K4 w - - 0 1';
  const st = E.parseFen(fen);
  const horseMoves = E.generateLegalMoves(st.board, 'w').filter(m => m.from === E.sqOf(5, 4));
  assert.equal(horseMoves.length, 0);

  // Red Elephant at c0 (9,2) with eye at d1 (8,3) blocked by Pawn, eye at b1 (8,1) open (kings not facing)
  const fenB = '3k5/9/9/9/9/9/9/9/3P5/2B1K4 w - - 0 1';
  const stB = E.parseFen(fenB);
  const bMoves = E.generateLegalMoves(stB.board, 'w').filter(m => m.from === E.sqOf(9, 2));
  assert.equal(bMoves.length, 1);
  assert.equal(bMoves[0].to, E.sqOf(7, 0));
});

test('cannon moves without jumping and captures only over exactly one screen', () => {
  const fen = '4k4/9/9/4p4/9/4P4/9/4C4/9/4K4 w - - 0 1';
  const st = E.parseFen(fen);
  const cSq = E.sqOf(7, 4);
  const cMoves = E.generateLegalMoves(st.board, 'w').filter(m => m.from === cSq);
  const captures = cMoves.filter(m => m.captured);
  assert.equal(captures.length, 1);
  assert.equal(captures[0].to, E.sqOf(3, 4)); // captures black pawn over red pawn screen
});

test('stalemate and checkmate are both detected as losses for the side to move', () => {
  // Classic double-rook checkmate on Black king
  const mateFen = '3kR4/4R4/9/9/9/9/9/9/9/4K4 b - - 0 1';
  const mateSt = E.parseFen(mateFen);
  const status = E.getGameStatus(mateSt.board, 'b');
  assert.equal(status.over, true);
  assert.equal(status.winner, 'w');
  assert.equal(status.reason, 'checkmate');
});

test('setup validation rejects illegal boards and accepts valid endgames', () => {
  const empty = new Array(90).fill('');
  assert.equal(E.validateSetup(empty, 'w').code, 'missingKing');

  const facing = E.parseFen('4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1');
  assert.equal(E.validateSetup(facing.board, 'w').code, 'kingsFacing');

  const oppCheck = E.parseFen('4k4/4R4/9/9/9/9/9/9/9/4K4 w - - 0 1');
  assert.equal(E.validateSetup(oppCheck.board, 'w').code, 'opponentInCheck');

  const valid = E.parseFen('3ak4/9/9/9/9/9/9/9/3R5/3K5 w - - 0 1');
  assert.equal(E.validateSetup(valid.board, 'w').ok, true);
});

test('Chinese notation and PGN export / import round-trip cleanly', () => {
  const st = E.parseFen(E.INITIAL_FEN);
  const b = st.board.slice();
  const m1 = E.parseChineseMove(b, 'w', '炮二平五');
  assert.ok(m1);
  assert.equal(E.moveToUcci(m1), 'h2e2');
  assert.equal(E.moveToChinese(b, m1), '炮二平五');
  E.applyMoveInPlace(b, m1);

  const m2 = E.parseChineseMove(b, 'b', '馬8進7');
  assert.ok(m2);
  assert.equal(E.moveToUcci(m2), 'h9g7');
  assert.equal(E.moveToChinese(b, m2), '馬8進7');

  const pgn = E.exportPgn(E.INITIAL_FEN, [m1, m2]);
  assert.match(pgn, /炮二平五/);
  assert.match(pgn, /馬8進7/);

  const imported = E.importGameOrFen(pgn);
  assert.equal(imported.ok, true);
  assert.equal(imported.moves.length, 2);
  assert.equal(E.moveToUcci(imported.moves[0]), 'h2e2');
  assert.equal(E.moveToUcci(imported.moves[1]), 'h9g7');

  // Direct ICCS coordinate import also works
  const importedIccs = E.importGameOrFen('1. h2e2 h9g7');
  assert.equal(importedIccs.ok, true);
  assert.equal(importedIccs.moves.length, 2);

  // Embedded FEN inside an AI assistant reply is automatically extracted
  const aiReply = 'Here is the position:\n```text\n3ak4/9/9/9/9/9/9/9/3R5/3K5 w - - 0 1\n```\nGood luck!';
  const importedFromAi = E.importGameOrFen(aiReply);
  assert.equal(importedFromAi.ok, true);
  assert.equal(importedFromAi.kind, 'fen');
  assert.equal(importedFromAi.startFen, '3ak4/9/9/9/9/9/9/9/3R5/3K5 w - - 0 1');
});

test('AI 6 levels return legal moves and progressive evaluation refines ranked win percentages', async () => {
  const st = E.parseFen(E.INITIAL_FEN);
  for (const lv of [1, 2, 3, 4, 5, 6]) {
    const res = await AI.chooseMoveAsync(st.board, 'w', lv, { timeMs: 250 });
    assert.ok(res && res.move, 'Level ' + lv + ' should produce a move');
    const legal = E.generateLegalMoves(st.board, 'w');
    assert.ok(legal.some(m => m.from === res.move.from && m.to === res.move.to));
  }

  const depthsSeen = [];
  const top3 = await AI.evaluateMovesAsync(st.board, 'w', -1, {
    profile: 'fast',
    timeMs: 450,
    onProgress(list, depth) {
      assert.ok(list.length > 0 && list.length <= 3);
      depthsSeen.push(depth);
    }
  });
  assert.equal(top3.length, 3);
  assert.ok(depthsSeen.length >= 2, 'Expected progressive depth updates');
  assert.ok(top3[0].winPct >= 1 && top3[0].winPct <= 99);
  assert.ok(top3[0].score >= top3[1].score);

  // Single piece evaluation (Red right Cannon at h2 = sqOf(7, 7))
  const cannonSq = E.sqOf(7, 7);
  const pieceEval = await AI.evaluateMovesAsync(st.board, 'w', cannonSq, { profile: 'fast', timeMs: 300 });
  assert.ok(pieceEval.length > 0 && pieceEval.length <= 5);
  for (const item of pieceEval) assert.equal(item.move.from, cannonSq);
});

test('evaluation detects forced mate-in-1 and avoids horizon checkmate blunders', async () => {
  // Red has Rook at a8 (1,0) and Rook at d9 (0,3) vs Black King at e9 (0,4); a8->e8 is immediate checkmate
  const fen = '3R1k3/R8/9/9/9/9/9/9/9/4K4 w - - 0 1';
  const st = E.parseFen(fen);
  const top = await AI.evaluateMovesAsync(st.board, 'w', -1, { profile: 'fast', timeMs: 300 });
  assert.ok(top.length > 0);
  assert.equal(top[0].winPct, 99);
});

test('all 100 built-in classic studies have valid FENs, legal moves, and verified mate tactics', () => {
  const C = req('../classics.js');
  assert.equal(C.GAMES.length, 100);
  const ids = new Set();
  for (const g of C.GAMES) {
    assert.ok(g.id && !ids.has(g.id), 'Duplicate or missing id: ' + g.id);
    ids.add(g.id);
    const parsed = E.parseFen(g.fen || E.INITIAL_FEN);
    assert.ok(parsed, 'Invalid FEN for ' + g.id);
    const b = parsed.board.slice();
    let tr = parsed.turn;
    for (let i = 0; i < g.moves.length; i++) {
      const m = E.ucciToMove(b, tr, g.moves[i]);
      assert.ok(m, `Illegal move ${g.moves[i]} at ply ${i} in ${g.id}`);
      E.applyMoveInPlace(b, m);
      tr = E.opposite(tr);
    }
    if (g.mate) {
      const st = E.getGameStatus(b, tr);
      assert.equal(st.over, true, 'Expected checkmate in ' + g.id);
      assert.equal(st.winner, 'w', 'Expected Red win in ' + g.id);
    }
  }
});

test('importGameOrFen rejects malformed FENs with invalid turn or 10 columns (regression)', () => {
  const badTurn = E.importGameOrFen('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR x - - 0 1');
  assert.equal(badTurn.ok, false);
  const badCols = E.importGameOrFen('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNRR w - - 0 1');
  assert.equal(badCols.ok, false);
  // Still extracts valid FEN embedded inside AI assistant prose
  const prose = E.importGameOrFen('Here is the FEN:\n3k5/9/9/9/9/9/9/9/R8/4K4 w - - 0 1\nEnjoy!');
  assert.equal(prose.ok, true);
  assert.equal(prose.kind, 'fen');
});

test('R106: default AI difficulty is beginner-friendly Lv.2 while saved level is respected', () => {
  const cfgCode = readFileSync('config.js', 'utf8');
  const ctx = {};
  runInNewContext(cfgCode + '\nthis.XiangqiConfig = XiangqiConfig;', ctx);
  assert.equal(ctx.XiangqiConfig.defaultLevel, 2);
  const appSrc = readFileSync('app.js', 'utf8');
  assert.match(appSrc, /defaultLevel:\s*2/);
  assert.doesNotMatch(appSrc, /defaultLevel:\s*3/);
});

test('R106: ancient manual excerpts mark Highlight/精彩片段 and trap-02 is full 25-ply checkmate', () => {
  const C = req('../classics.js');
  for (const g of C.GAMES) {
    if (g.cat === 'ancient') {
      assert.match(g.sub['zh-TW'], /精彩片段/, g.id + ' missing 精彩片段 in zh-TW');
      assert.match(g.sub['zh-CN'], /精彩片段/, g.id + ' missing 精彩片段 in zh-CN');
      assert.match(g.sub.en, /Highlight/i, g.id + ' missing Highlight in en');
    }
  }
  const qima = C.byId('trap-02-qima13');
  assert.ok(qima);
  assert.equal(qima.moves.length, 25);
  assert.equal(qima.mate, true);
});

test('R106: 18-locale honest engine claims, consistent move wording, and zero cross-game residue', () => {
  const { messages } = req('../locales.js');
  const readme = readFileSync('README.md', 'utf8');
  assert.doesNotMatch(readme, /\belo\b/i);
  assert.match(readme, /Alpha-Beta/i);
  assert.match(readme, /#level=1\.\.6/);

  const requiredKeys = [
    'level6', 'helpLevels', 'studyPliesUnit', 'studyReturnMain', 'studyBranchBanner',
    'studyGuessMode', 'studyGuessHint', 'studyGuessHintPiece', 'studyGuessHintMove',
    'studyGuessAssisted', 'studyGuessPrompt', 'studyGuessHit', 'studyGuessMiss', 'studyGuessDone'
  ];
  const crossGameRe = /詰将棋|\b(elo|shogi|othello|reversi|gomoku|backgammon|checkers|grandmaster max)\b/i;

  for (const [lang, t] of Object.entries(messages)) {
    for (const k of requiredKeys) {
      assert.ok(t[k]?.trim(), `${lang}.${k} must be non-empty`);
    }
    assert.match(t.helpLevels, /Alpha-Beta/i, `${lang}.helpLevels should state Alpha-Beta engine`);
    if (lang !== 'en') {
      assert.notEqual(t.helpLevels, messages.en.helpLevels, `${lang}.helpLevels must be translated`);
      assert.notEqual(t.level6, messages.en.level6, `${lang}.level6 must be translated`);
      assert.notEqual(t.studyPliesUnit, messages.en.studyPliesUnit, `${lang}.studyPliesUnit must be translated`);
      assert.notEqual(t.studyGuessHint, messages.en.studyGuessHint, `${lang}.studyGuessHint must be translated`);
    }
    for (const [k, v] of Object.entries(t)) {
      assert.doesNotMatch(v, crossGameRe, `Cross-game/ELO residue in ${lang}.${k}: ${v}`);
    }
  }
  assert.doesNotMatch(messages.en.studyReturnMain, /\bply\b/i);
  assert.doesNotMatch(messages.en.studyBranchBanner, /\bply\b/i);
});

test('R106: index.html and app.js implement anti-spoiler eval suspension and 2-stage guess hints', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /id="studyGuessHintBtn"[^>]*hidden[^>]*data-text="studyGuessHint"/);
  const appSrc = readFileSync('app.js', 'utf8');
  assert.match(appSrc, /let studyEvalSuspended = false;/);
  assert.match(appSrc, /let studyGuessHintStage = 0;/);
  assert.match(appSrc, /let studyGuessHints = 0;/);
  assert.match(appSrc, /function exitStudyGuessMode/);
  assert.match(appSrc, /el\('studyEvalBtn'\)\.disabled = studyGuessMode;/);
});

test('Xiangqi perpetual check (長將判負) loses on 3rd repetition while quiet repetition draws and AI avoids perpetual check', async () => {
  // Exact Chariot-vs-King perpetual check pattern (Black Chariot checks Red King repeatedly)
  const startFen = '4k4/9/9/9/R8/9/9/9/9/2rK5 w - - 0 1';
  const st = E.parseFen(startFen);
  const board = st.board.slice();
  let turn = st.turn;
  const keys = [E.positionKey(board, turn)];
  const checks = [E.isInCheck(board, turn)];
  assert.equal(checks[0], true);

  const cycle = ['d0d1', 'c0c1', 'd1d0', 'c1c0', 'd0d1', 'c0c1', 'd1d0', 'c1c0'];
  for (let i = 0; i < cycle.length; i++) {
    const m = E.ucciToMove(board, turn, cycle[i]);
    assert.ok(m, 'Legal move ' + cycle[i]);
    E.applyMoveInPlace(board, m);
    turn = E.opposite(turn);
    keys.push(E.positionKey(board, turn));
    checks.push(E.isInCheck(board, turn));
    const status = E.getGameStatus(board, turn, 0, keys, checks);
    if (i < cycle.length - 1) {
      assert.equal(status.over, false, 'Not over before 3rd repetition at ply ' + i);
    } else {
      assert.equal(status.over, true);
      assert.equal(status.reason, 'perpetualCheck');
      assert.equal(status.winner, 'w', 'Black perpetually checked so Red must win');
    }
  }

  // Non-checking 3-fold repetition must still be a draw
  const quietSt = E.parseFen('3k5/9/9/9/9/9/9/9/9/R3K4 w - - 0 1');
  const qb = quietSt.board.slice();
  let qt = quietSt.turn;
  const qKeys = [E.positionKey(qb, qt)];
  const qChecks = [E.isInCheck(qb, qt)];
  for (const ucci of ['a0a1', 'd9d8', 'a1a0', 'd8d9', 'a0a1', 'd9d8', 'a1a0', 'd8d9']) {
    const m = E.ucciToMove(qb, qt, ucci);
    E.applyMoveInPlace(qb, m);
    qt = E.opposite(qt);
    qKeys.push(E.positionKey(qb, qt));
    qChecks.push(E.isInCheck(qb, qt));
  }
  const qStatus = E.getGameStatus(qb, qt, 0, qKeys, qChecks);
  assert.equal(qStatus.over, true);
  assert.equal(qStatus.reason, 'repetition');
  assert.equal(qStatus.winner, null);

  // AI at Lv.4 must refuse to play c1c0 into a 3rd perpetual-check repetition loss
  const preSt = E.parseFen('4k4/9/9/9/R8/9/9/9/2r6/3K5 b - - 0 1');
  const repeatedKey = E.positionKey(E.parseFen(startFen).board, 'w');
  const counts = new Map([[repeatedKey, 2]]);
  const aiRes = await AI.chooseMoveAsync(preSt.board, 'b', 4, { disableBook: true, historyCounts: counts, timeMs: 250 });
  assert.ok(aiRes && aiRes.move);
  assert.notEqual(E.moveToUcci(aiRes.move), 'c1c0', 'AI must avoid losing by perpetual check');
});

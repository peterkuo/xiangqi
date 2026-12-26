# Xiangqi

Play online: https://peterkuo.github.io/xiangqi/

More tools: https://peterkuo.github.io/webApps/

A calm, minimal offline Chinese Chess (Xiangqi) web app built for phones, tablets, and desktops.

## Features

- **Play vs. 6-level AI**: Beginner, Park Player, Club Amateur, Strong Player, Master, and Engine Max (defaults to Beginner-friendly Lv.2 on first launch while remembering your last choice). Powered by a pure-JavaScript Alpha-Beta search engine with quiescence search, a Zobrist transposition table, and an opening book; actual playing strength scales with each level's node/time budget and your device CPU speed without freezing the UI.
- **Full Chinese Chess rules**: Horse leg blocking, elephant eye blocking, cannon screen capture, facing generals, checkmate, stalemate, insufficient material, 60-move draw, and threefold repetition.
- **Tactile wood board & controls**: Undo (full round, continuous), Redo (continuous), Swap sides (flips board 180°), and toggleable **Evaluate** mode that overlays win-rate percentages and arrows for the top 3 moves—or for a single selected piece.
- **Classic games & study**: Replay 100 built-in studies (annotated ancient highlights, openings, mates, traps, and endgames), plus Guess-the-Move mode with anti-spoiler evaluation lock and 2-stage hints.
- **Endgame setup**: Place pieces freely from a wooden tray with legal-square highlighting and automatic board validation.
- **Standard PGN & FEN support**: Export `.pgn` files (Chinese notation) or FEN strings, and import FEN, Chinese vertical-file notation (`炮二平五`), or ICCS coordinates (`h2e2`).
- **Offline & portable**: Works completely offline via Service Worker or as a single portable HTML file (`Ctrl+S` / `⌘S`).
- **URL parameters**: Supports `#level=1..6`, `#side=red|black`, `#mode=endgame`, and `#fen=...`.
- **18 languages**: Automatic primary-language detection with English fallback.

## Install & Offline Use

- **iPhone / iPad (Safari)**: Tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome)**: Open the **⋮** menu → **Install** or **Add to Home screen**.
- **Single-file offline HTML**: Press `Ctrl+S` / `⌘S` or use **?** → **Download offline HTML**.

## Local Development

```powershell
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/xiangqi.test.mjs
node tools/preview.mjs
```

I write under the pen name TaiOne, which sounds like Taiwan. I hope these little tools bring Taiwan a little closer to your heart.

[MIT License](LICENSE)

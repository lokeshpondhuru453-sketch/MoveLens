# MoveLens — Chess Game Analyzer

MoveLens is a browser-only PGN analyser built with React, TypeScript, Vite, chess.js and Stockfish WASM. It does not require a backend or login.

## Run locally

Use Node.js 20 or newer.

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite. The `postinstall` / `predev` setup script copies Stockfish's lite single-threaded JavaScript and WASM files into `public/engine`. It also downloads the five A–E TSV volumes from `lichess-org/chess-openings` into `public/openings/lichess-openings.tsv` when the bundled starter catalogue is present. If the download is unavailable, the small included starter catalogue remains available and engine analysis still works.

Run checks:

```powershell
npm test
npm run build
```

## Current analysis pipeline

- PGN validation and multiple-game parsing use `chess.js`.
- Stockfish 19 lite single-threaded WASM runs in a Web Worker; it does not require cross-origin isolation and is intended to be the mobile-friendly build.
- Every ply is analysed before and after the played move. The before-position search uses MultiPV 2.
- Scores are normalized to White's perspective; mate scores and checkmate/stalemate positions are handled separately.
- Move loss is the mover's win-percentage drop. The supplied win% and move-accuracy formulas are used.
- Move labels are attached to the move's destination square in the review board. Selecting a move in the notation strip updates the board and its badge.
- Analysis is cached in localStorage by move sequence and depth. Cancel stops the worker search.
- The Lichess opening-name data is CC0. Stockfish.js is GPL-3.0; see the upstream package's licence and source before redistributing a production build.

## Classification notes

The classification thresholds and priority are centralized in `src/analysis/engine.ts` and `src/analysis/classification.ts`. Brilliant and Great are heuristic interpretations of the requested criteria: Brilliant checks a best-move material sacrifice across the engine principal variation; Great checks whether MultiPV's second line loses more than 10 win-percentage points compared with the best line. Miss requires the preceding opponent move to have lost more than 5 points and the current move to miss a best continuation by more than 5 points.

The estimated rating is explicitly a rough accuracy-to-number mapping, not a FIDE rating. Its tunable formula is in `estimateRating()` with an explanatory code comment.

## Data and licences

- `lichess-org/chess-openings`: CC0 1.0, opening names and move sequences.
- Stockfish.js: GPL-3.0. The `stockfish` npm package provides the lite single-threaded WebAssembly build.
- `chess.js`: BSD-2-Clause.

## Interactive Game Review practice

The move-review screen includes three practice actions:

- **Show**: opens the position before the selected played move and draws Stockfish's best-move arrow.
- **Best**: applies Stockfish's recommended move, then lets you continue playing legal moves from that resulting position.
- **Retry**: resets to the position before the played move and lets you try a move yourself. MoveLens compares your first attempt with Stockfish's stored best move, then lets you continue exploring the line.

Practice moves are temporary and do not modify the imported PGN or the saved analysis. Board interaction is click-to-select and click-to-move; promotions currently default to a queen.

## Authentication setup

MoveLens now includes Google OAuth and phone OTP account sign-in through Supabase. Follow [`README_AUTH_SETUP.md`](./README_AUTH_SETUP.md) to configure your Supabase project, Google OAuth credentials, and SMS provider before running the app.

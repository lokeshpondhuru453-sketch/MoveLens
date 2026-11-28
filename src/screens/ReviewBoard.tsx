import { useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import type { ParsedGame } from "../pgn/parse";
import type { GameAnalysis } from "../analysis/types";
import { LABEL_META } from "../analysis/classification";

interface Props {
  game: ParsedGame;
  analysis: GameAnalysis;
  initialPly?: number;
  onBack: () => void;
}

type PracticeMode = "review" | "show" | "best" | "retry";
const files = "abcdefgh";
const glyphs: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};

export default function ReviewBoard({ game, analysis, initialPly = 0, onBack }: Props) {
  const [ply, setPly] = useState(initialPly);
  const [flipped, setFlipped] = useState(false);
  const [mode, setMode] = useState<PracticeMode>("review");
  const [practiceFen, setPracticeFen] = useState<string | null>(null);
  const [practiceMoves, setPracticeMoves] = useState<string[]>([]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [practiceMessage, setPracticeMessage] = useState("");
  const [firstAttemptChecked, setFirstAttemptChecked] = useState(false);

  const currentMove = game.moves[ply - 1];
  const moveAnalysis = analysis.moves[ply - 1];
  const bestUci = moveAnalysis?.bestMoveUci ?? null;
  const bestFrom = bestUci?.slice(0, 2) as Square | undefined;
  const bestTo = bestUci?.slice(2, 4) as Square | undefined;
  const beforeFen = currentMove?.before ?? game.startFen;
  const reviewFen = ply === 0 ? game.startFen : currentMove?.after ?? game.startFen;

  const startPractice = (nextMode: "best" | "retry" | "show") => {
    if (!currentMove || !moveAnalysis) return;
    setSelected(null);
    setPracticeMoves([]);
    setFirstAttemptChecked(false);
    if (nextMode === "show") {
      setMode("show");
      setPracticeFen(beforeFen);
      setPracticeMessage(bestUci ? "The green arrow shows Stockfish's recommended move." : "No best move is available for this position.");
      return;
    }
    if (!bestUci) {
      setPracticeMessage("Stockfish did not provide a best move for this position.");
      return;
    }
    if (nextMode === "retry") {
      setMode("retry");
      setPracticeFen(beforeFen);
      setPracticeMessage("Your turn: find the best move. Select a piece, then its destination square.");
      return;
    }
    try {
      const chess = new Chess(beforeFen);
      const played = chess.move({
        from: bestUci.slice(0, 2) as Square,
        to: bestUci.slice(2, 4) as Square,
        promotion: (bestUci[4] as "q" | "r" | "b" | "n" | undefined) ?? "q",
      });
      if (!played) throw new Error("Engine move is not legal in this position.");
      setMode("best");
      setPracticeFen(chess.fen());
      setPracticeMoves([played.san]);
      setPracticeMessage(`Best move played: ${played.san}. Continue playing from this position; all legal moves are enabled.`);
    } catch {
      setPracticeMessage("Could not apply Stockfish's recommended move. Please select another move.");
    }
  };

  const returnToReview = () => {
    setMode("review");
    setPracticeFen(null);
    setPracticeMoves([]);
    setSelected(null);
    setPracticeMessage("");
    setFirstAttemptChecked(false);
  };

  const liveFen = mode === "review" ? reviewFen : practiceFen ?? beforeFen;
  const liveChess = useMemo(() => new Chess(liveFen), [liveFen]);
  const legalTargets = useMemo(() => {
    if (!selected || (mode !== "best" && mode !== "retry")) return [] as Square[];
    return liveChess.moves({ square: selected, verbose: true }).map((move) => move.to);
  }, [liveChess, mode, selected]);

  const makePracticeMove = (from: Square, to: Square) => {
    const chess = new Chess(liveFen);
    try {
      const made = chess.move({ from, to, promotion: "q" });
      if (!made) return;
      const nextMoves = [...practiceMoves, made.san];
      setPracticeFen(chess.fen());
      setPracticeMoves(nextMoves);
      setSelected(null);
      if (mode === "retry" && !firstAttemptChecked) {
        const attemptedUci = `${made.from}${made.to}${made.promotion ?? ""}`;
        const best = bestUci ?? "";
        const isBest = attemptedUci === best || (best.length >= 4 && attemptedUci.slice(0, 4) === best.slice(0, 4) && (made.promotion ?? "q") === (best[4] ?? "q"));
        setFirstAttemptChecked(true);
        setPracticeMessage(isBest
          ? `Correct! ${made.san} matches Stockfish's best move. Keep playing from here.`
          : `${made.san} is legal, but Stockfish recommends ${moveAnalysis?.bestMoveSan ?? best}. You can continue the line or Retry to try again.`);
      } else {
        setPracticeMessage(`${made.san} played. Continue exploring this position. ${chess.isCheckmate() ? "Checkmate!" : chess.isDraw() ? "The position is a draw." : ""}`);
      }
    } catch {
      setSelected(null);
    }
  };

  const onSquareClick = (square: Square) => {
    if (mode !== "best" && mode !== "retry") return;
    const piece = liveChess.get(square);
    if (selected && legalTargets.includes(square)) {
      makePracticeMove(selected, square);
      return;
    }
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (piece && piece.color === liveChess.turn()) {
      setSelected(square);
      return;
    }
    setSelected(null);
  };

  const board = useMemo(() => {
    const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const cols = flipped ? [...files].reverse() : [...files];
    return ranks.flatMap((rank) => cols.map((file) => {
      const square = `${file}${rank}` as Square;
      const piece = liveChess.get(square);
      return { square, piece: piece ? `${piece.color}${piece.type.toUpperCase()}` : null };
    }));
  }, [liveChess, flipped]);

  const squareCenter = (square: string) => {
    const fileIndex = files.indexOf(square[0]);
    const rank = Number(square[1]);
    const col = flipped ? 7 - fileIndex : fileIndex;
    const row = flipped ? rank - 1 : 8 - rank;
    return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
  };
  const bestArrow = mode === "show" && bestFrom && bestTo
    ? { from: squareCenter(bestFrom), to: squareCenter(bestTo) }
    : null;

  const sanForUci = (fen: string, uci: string | null) => {
    if (!uci) return "—";
    try {
      const chess = new Chess(fen);
      return chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as "q" | "r" | "b" | "n" | undefined) ?? "q" })?.san ?? uci;
    } catch { return uci; }
  };
  const bestLineSan = () => {
    if (!moveAnalysis) return "";
    const chess = new Chess(beforeFen);
    const output: string[] = [];
    for (const uci of moveAnalysis.bestLine) {
      try {
        const move = chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as "q" | "r" | "b" | "n" | undefined) ?? "q" });
        if (!move) break;
        output.push(move.san);
      } catch { break; }
    }
    return output.join(" ");
  };
  const fmt = (cp: number | null) => cp === null ? "—" : cp > 9000 ? "M+" : cp < -9000 ? "M−" : `${cp >= 0 ? "+" : ""}${(cp / 100).toFixed(2)}`;
  const activeLabel = moveAnalysis?.label;
  const moveNumber = Math.ceil(ply / 2);
  const turn = mode === "best" || mode === "retry" ? `${liveChess.turn() === "w" ? "White" : "Black"} to move` : ply === 0 ? "White to move" : ply % 2 ? "Black to move" : "White to move";
  const isPractice = mode === "best" || mode === "retry";

  return <main className="review-board-screen">
    <header className="review-board-top">
      <button className="icon-button" onClick={onBack}>←</button>
      <div><small>GAME REVIEW</small><h1>{game.white} vs {game.black}</h1></div>
      <button className="icon-button" onClick={() => setFlipped((value) => !value)} aria-label="Flip board">⇅</button>
    </header>
    <div className="eval-strip"><span>WHITE</span><div className="eval-track"><i style={{ width: `${Math.max(3, Math.min(97, moveAnalysis?.afterWin ?? 50))}%` }} /></div><span>BLACK</span></div>

    <section className="review-board-card">
      <div className="review-board-meta"><span>{turn}</span><span>{isPractice ? `Practice · ${practiceMoves.length} moves` : `${ply}/${game.moves.length} plies · depth ${analysis.depth}`}</span></div>
      <div className="review-board-wrap">
        <div className="chessboard review-chessboard" role="group" aria-label="Chessboard replay">
          {board.map(({ square, piece }) => {
            const moveTo = mode === "review" && currentMove?.to === square;
            const marked = mode === "review" && currentMove && (currentMove.from === square || moveTo);
            const light = (files.indexOf(square[0]) + Number(square[1])) % 2 === 0;
            const isTarget = legalTargets.includes(square);
            return <button type="button" key={square}
              className={`chess-square ${light ? "light" : "dark"} ${marked ? "last-move" : ""} ${selected === square ? "selected" : ""}`}
              aria-label={`${square}${piece ? ` ${piece}` : ""}`} onClick={() => onSquareClick(square)}>
              {piece && <span className={`piece ${piece[0] === "w" ? "white-piece" : "black-piece"}`}>{glyphs[piece]}</span>}
              {isTarget && <span className="target-dot" />}
              {moveTo && activeLabel && <span className="square-move-badge" style={{ background: LABEL_META[activeLabel].color }}>{LABEL_META[activeLabel].symbol}</span>}
              {square[0] === (flipped ? "h" : "a") && <small className="rank-label">{square[1]}</small>}
              {Number(square[1]) === (flipped ? 8 : 1) && <small className="file-label">{square[0]}</small>}
            </button>;
          })}
        </div>
        {bestArrow && <svg className="best-move-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label={`Best move arrow from ${bestFrom} to ${bestTo}`}>
          <defs><marker id="best-move-arrowhead" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L5,2.5 L0,5 Z" fill="#8ee34f" /></marker></defs>
          <line x1={bestArrow.from.x} y1={bestArrow.from.y} x2={bestArrow.to.x} y2={bestArrow.to.y} stroke="#8ee34f" strokeWidth="2.1" strokeLinecap="round" markerEnd="url(#best-move-arrowhead)" />
          <circle cx={bestArrow.from.x} cy={bestArrow.from.y} r="2.2" fill="#8ee34f" stroke="#20331b" strokeWidth=".5" />
        </svg>}
      </div>
      <div className="review-move-caption"><div><small>{isPractice ? "POSITION EXPLORER" : `MOVE ${moveNumber}${ply % 2 ? " · WHITE" : " · BLACK"}`}</small><strong>{isPractice ? (practiceMoves.length ? practiceMoves.join(" ") : "Practice position") : `${currentMove?.san ?? "Starting position"}${activeLabel ? ` ${LABEL_META[activeLabel].symbol}` : ""}`}</strong></div><span className="review-label" style={activeLabel ? { color: LABEL_META[activeLabel].color } : undefined}>{isPractice ? "Practice mode" : activeLabel ?? "Start position"}</span></div>
    </section>

    <section className="feedback-card">
      <div className="feedback-heading"><div><small>{isPractice ? "INTERACTIVE PRACTICE" : "MOVE FEEDBACK"}</small><h2>{isPractice ? "Explore this position" : currentMove ? `${currentMove.color === "w" ? "White" : "Black"} played ${currentMove.san}` : "Game start"}</h2></div><span className="pending-tag">{isPractice ? "LOCAL SANDBOX" : activeLabel ? `STOCKFISH · DEPTH ${analysis.depth}` : "START POSITION"}</span></div>
      {isPractice ? <>
        <p>{practiceMessage || "Play legal moves on the board to explore this position."}</p>
        <div className="practice-history"><small>YOUR LINE</small><strong>{practiceMoves.length ? practiceMoves.map((san, index) => `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ""}${san}`).join(" ") : "No moves played yet"}</strong></div>
        <div className="practice-actions"><button type="button" onClick={() => startPractice("retry")}>↻ Reset position</button><button type="button" onClick={returnToReview}>Return to game review</button></div>
        <small className="practice-note">Practice moves are temporary and do not change your imported PGN or Stockfish analysis.</small>
      </> : currentMove && moveAnalysis ? <>
        <p>{moveAnalysis.explanation} {LABEL_META[activeLabel!].description}</p>
        <div className="feedback-facts">
          <div><small>Played move</small><strong>{currentMove.san} {moveAnalysis.symbol}</strong></div>
          <div><small>Best move</small><strong>{moveAnalysis.bestMoveSan ?? "—"}</strong></div>
          <div><small>Win% loss</small><strong>{moveAnalysis.loss?.toFixed(1) ?? "—"}%</strong></div>
          <div><small>Before</small><strong>{fmt(moveAnalysis.beforeCpWhite)}</strong></div>
          <div><small>After</small><strong>{fmt(moveAnalysis.afterCpWhite)}</strong></div>
          <div><small>Opponent reply</small><strong>{sanForUci(currentMove.after, moveAnalysis.opponentReply)}</strong></div>
        </div>
        <div className="review-training-actions">
          <button type="button" onClick={() => startPractice("show")} disabled={!bestUci}>↗ Show</button>
          <button type="button" onClick={() => startPractice("best")} disabled={!bestUci}>★ Best</button>
          <button type="button" onClick={() => startPractice("retry")} disabled={!bestUci}>↻ Retry</button>
        </div>
        {mode === "show" && <div className="engine-placeholder"><strong>Best continuation</strong><p>{bestLineSan() || "No principal variation available."}</p><small>Opponent's strongest reply after your played move: {sanForUci(currentMove.after, moveAnalysis.opponentReply)}</small><button type="button" className="practice-inline-button" onClick={() => startPractice("best")}>Play best move and continue</button></div>}
      </> : <p>Choose a move from the move list below to see its classification, engine evaluation and best continuation.</p>}
    </section>

    {!isPractice && <>
      <section className="review-notation"><div className="section-title"><h2>Moves</h2><span>{game.moves.length} plies</span></div><div className="notation-strip">{Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, index) => <div className="notation-pair" key={index}><small>{index + 1}.</small><button className={ply === index * 2 + 1 ? "active" : ""} onClick={() => { setPly(index * 2 + 1); returnToReview(); }}>{game.moves[index * 2]?.san}<em style={{ color: LABEL_META[analysis.moves[index * 2].label].color }}>{analysis.moves[index * 2].symbol}</em></button>{game.moves[index * 2 + 1] && <button className={ply === index * 2 + 2 ? "active" : ""} onClick={() => { setPly(index * 2 + 2); returnToReview(); }}>{game.moves[index * 2 + 1].san}<em style={{ color: LABEL_META[analysis.moves[index * 2 + 1].label].color }}>{analysis.moves[index * 2 + 1].symbol}</em></button>}</div>)}</div></section>
      <footer className="review-nav"><button onClick={() => { setPly(0); returnToReview(); }} disabled={ply === 0}>|‹</button><button onClick={() => { setPly((value) => Math.max(0, value - 1)); returnToReview(); }} disabled={ply === 0}>‹ Previous</button><span>{ply}/{game.moves.length}</span><button onClick={() => { setPly((value) => Math.min(game.moves.length, value + 1)); returnToReview(); }} disabled={ply === game.moves.length}>Next ›</button><button onClick={() => { setPly(game.moves.length); returnToReview(); }} disabled={ply === game.moves.length}>›|</button></footer>
    </>}
  </main>;
}

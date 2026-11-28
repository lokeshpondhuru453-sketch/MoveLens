import { useMemo, useRef, useState, type DragEvent } from "react";
import { Chess, type Square } from "chess.js";

interface Props {
  onBack: () => void;
  importedMoves?: string[];
}

const files = "abcdefgh";
const glyphs: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};

export default function AnalysisBoard({ onBack, importedMoves = [] }: Props) {
  const chessRef = useRef(new Chess());
  const [fen, setFen] = useState(chessRef.current.fen());
  const [selected, setSelected] = useState<Square | null>(null);
  const [targets, setTargets] = useState<Square[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [message, setMessage] = useState("Select a piece, then tap a highlighted square to move it.");
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [moveList, setMoveList] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Generate short, local chess-piece sounds with Web Audio; no sound files or network needed.
  const playMoveSound = (capture: boolean) => {
    if (!soundEnabled || typeof window === "undefined") return;
    try {
      const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = audioContextRef.current ?? new AudioContextClass();
      audioContextRef.current = context;
      if (context.state === "suspended") void context.resume();

      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(capture ? 245 : 390, now);
      oscillator.frequency.exponentialRampToValueAtTime(capture ? 115 : 190, now + 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(capture ? 0.16 : 0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (capture ? 0.11 : 0.075));
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + (capture ? 0.12 : 0.085));
    } catch {
      // Audio is an enhancement; a browser audio restriction must not block chess moves.
    }
  };

  const board = useMemo(() => {
    const position = new Chess(fen);
    const rows: Array<{ square: Square; piece: string | null }[]> = [];
    const rankOrder = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const fileOrder = flipped ? [...files].reverse() : [...files];
    for (const rank of rankOrder) {
      const row: Array<{ square: Square; piece: string | null }> = [];
      for (const file of fileOrder) {
        const square = `${file}${rank}` as Square;
        const piece = position.get(square);
        row.push({ square, piece: piece ? `${piece.color}${piece.type.toUpperCase()}` : null });
      }
      rows.push(row);
    }
    return rows;
  }, [fen, flipped]);

  const sync = () => {
    const chess = chessRef.current;
    setFen(chess.fen());
    setMoveList(chess.history());
    setSelected(null);
    setTargets([]);
    setLastMove(chess.history({ verbose: true }).slice(-1)[0] ? {
      from: chess.history({ verbose: true }).slice(-1)[0].from,
      to: chess.history({ verbose: true }).slice(-1)[0].to,
    } : null);
    setMessage(chess.isCheckmate() ? `Checkmate — ${chess.turn() === "w" ? "Black" : "White"} wins.` : chess.isDraw() ? "Draw position." : chess.isCheck() ? `${chess.turn() === "w" ? "White" : "Black"} is in check.` : `${chess.turn() === "w" ? "White" : "Black"} to move.`);
  };

  const tryMove = (from: Square, to: Square) => {
    try {
      const position = chessRef.current;
      const destinationPiece = position.get(to);
      const movingPiece = position.get(from);
      const isEnPassant = movingPiece?.type === "p" && from[0] !== to[0] && !destinationPiece;
      position.move({ from, to, promotion: "q" });
      playMoveSound(Boolean(destinationPiece) || isEnPassant);
      sync();
    } catch {
      setMessage("That move is not legal. Choose one of the highlighted squares.");
      setSelected(null);
      setTargets([]);
    }
  };

  const chooseSquare = (square: Square) => {
    const chess = chessRef.current;
    if (selected && targets.includes(square)) {
      tryMove(selected, square);
      return;
    }
    const piece = chess.get(square);
    if (piece && piece.color === chess.turn()) {
      setSelected(square);
      setTargets(chess.moves({ square, verbose: true }).map((move) => move.to));
      setMessage(`${piece.color === "w" ? "White" : "Black"} ${piece.type.toUpperCase()} selected. Choose a highlighted destination.`);
      return;
    }
    setSelected(null);
    setTargets([]);
  };

  const undo = () => {
    if (!chessRef.current.undo()) return;
    sync();
  };

  const reset = () => {
    chessRef.current.reset();
    sync();
    setMessage("Board reset. White to move.");
  };

  const loadImported = () => {
    if (!importedMoves.length) return;
    const chess = new Chess();
    try {
      importedMoves.forEach((san) => chess.move(san));
      chessRef.current = chess;
      sync();
      setMessage("Loaded the final position from your imported PGN. Continue exploring variations.");
    } catch {
      setMessage("Could not load the imported game position.");
    }
  };

  const dragStart = (event: DragEvent<HTMLButtonElement>, square: Square) => {
    const piece = chessRef.current.get(square);
    if (!piece || piece.color !== chessRef.current.turn()) {
      event.preventDefault();
      return;
    }
    setSelected(square);
    setTargets(chessRef.current.moves({ square, verbose: true }).map((move) => move.to));
    event.dataTransfer.setData("text/plain", square);
    event.dataTransfer.effectAllowed = "move";
  };

  return (
    <main className="analysis-screen">
      <header className="analysis-topbar">
        <button className="icon-button" onClick={onBack} aria-label="Back">←</button>
        <div><p className="eyebrow">MOVELENS · PLAY & EXPLORE</p><h1>Analysis Board</h1></div>
        <span className="local-badge">LOCAL</span>
      </header>

      <section className="board-card">
        <div className="board-meta"><span>{chessRef.current.turn() === "w" ? "White" : "Black"} to move</span><span>{chessRef.current.isCheck() ? "CHECK" : "FREE ANALYSIS"}</span></div>
        <div className="chessboard" role="group" aria-label="Interactive chessboard">
          {board.flatMap((row) => row.map(({ square, piece }) => {
            const fileIndex = files.indexOf(square[0]);
            const rank = Number(square[1]);
            const light = (fileIndex + rank) % 2 === 0;
            const isTarget = targets.includes(square);
            const isSelected = selected === square;
            const isLast = lastMove?.from === square || lastMove?.to === square;
            return <button
              key={square}
              type="button"
              className={`chess-square ${light ? "light" : "dark"} ${isSelected ? "selected" : ""} ${isTarget ? "legal-target" : ""} ${isLast ? "last-move" : ""}`}
              aria-label={`${square}${piece ? ` ${piece[0] === "w" ? "white" : "black"} ${piece[1]}` : " empty"}`}
              onClick={() => chooseSquare(square)}
              draggable={!!piece && piece[0] === (chessRef.current.turn() === "w" ? "w" : "b")}
              onDragStart={(event) => dragStart(event, square)}
              onDragOver={(event) => { if (selected || targets.length) event.preventDefault(); }}
              onDrop={(event) => { event.preventDefault(); const from = event.dataTransfer.getData("text/plain") as Square; if (from) tryMove(from, square); }}
            >
              {piece && <span className={`piece ${piece[0] === "w" ? "white-piece" : "black-piece"}`}>{glyphs[piece]}</span>}
              {isTarget && <span className={piece ? "capture-ring" : "target-dot"} />}
              {(!flipped ? square[0] === "a" : square[0] === "h") && <small className="rank-label">{rank}</small>}
              {(!flipped ? rank === 1 : rank === 8) && <small className="file-label">{square[0]}</small>}
            </button>;
          }))}
        </div>
        <p className="board-message" aria-live="polite">{message}</p>
        <div className="board-actions">
          <button className="secondary-button" onClick={undo} disabled={!moveList.length}>↶ Undo</button>
          <button className="secondary-button" onClick={() => setFlipped((value) => !value)}>⇅ Flip</button>
          <button className="secondary-button" onClick={reset}>↺ Reset</button>
          <button className="secondary-button sound-toggle" onClick={() => setSoundEnabled((value) => !value)} aria-pressed={soundEnabled} aria-label={soundEnabled ? "Turn move sounds off" : "Turn move sounds on"}>{soundEnabled ? "🔊 Sound on" : "🔇 Sound off"}</button>
        </div>
        {importedMoves.length > 0 && <button className="load-game-button" onClick={loadImported}>Load imported game's final position</button>}
      </section>

      <section className="panel move-history-panel">
        <div className="panel-heading"><div><p className="eyebrow">YOUR VARIATION</p><h3>Move history</h3></div><span className="file-icon">{moveList.length} PLY</span></div>
        {moveList.length ? <div className="variation-list">{Array.from({ length: Math.ceil(moveList.length / 2) }, (_, index) => <span key={index}><b>{index + 1}.</b> {moveList[index * 2]}{moveList[index * 2 + 1] ? `  ${moveList[index * 2 + 1]}` : ""}</span>)}</div> : <p className="muted">No moves yet. Move pieces on the board to explore a line.</p>}
      </section>
      <p className="board-footnote">MoveLens free board · Drag pieces or tap a piece and destination. Promotions default to a queen.</p>
    </main>
  );
}

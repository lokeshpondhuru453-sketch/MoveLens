import { useState, type ChangeEvent } from "react";
import { parsePgn, type ParsedGame } from "../pgn/parse";

interface Props {
  depth: number;
  onDepthChange: (depth: number) => void;
  onAnalyze: (game: ParsedGame) => void;
  onOpenBoard: () => void;
}

export default function ImportScreen({ depth, onDepthChange, onAnalyze, onOpenBoard }: Props) {
  const [text, setText] = useState("");
  const [games, setGames] = useState<ParsedGame[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [hasValidated, setHasValidated] = useState(false);

  const update = (value: string) => {
    setText(value);
    setGames([]);
    setErrors([]);
    setHasValidated(false);
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pgn")) {
      setErrors(["Please choose a .pgn file."]);
      input.value = "";
      return;
    }
    try {
      update(await file.text());
    } catch {
      setErrors(["The file could not be opened. Please try another PGN file."]);
    }
    input.value = "";
  };

  const analyze = () => {
    setHasValidated(true);
    const parsed = parsePgn(text);
    setErrors(parsed.errors);
    setGames(parsed.games);
    if (parsed.games.length === 1 && parsed.errors.length === 0) onAnalyze(parsed.games[0]);
  };

  return (
    <main className="import-screen">
      <header className="brand-row">
        <div className="brand-mark" aria-hidden="true">♞</div>
        <div><p className="eyebrow">YOUR PERSONAL CHESS LAB</p><h1>MoveLens</h1></div>
        <span className="local-badge">● LOCAL</span>
      </header>

      <section className="intro">
        <p className="eyebrow">GAME REVIEW</p>
        <h2>Every move has<br /><span>a story.</span></h2>
        <p className="muted">Import a game to uncover the ideas, missed chances and brilliant moves behind it.</p>
      </section>

      <section className="panel import-panel" aria-label="Import a chess game">
        <div className="panel-heading">
          <div><p className="eyebrow">STEP 01</p><h3>Bring your game</h3></div>
          <span className="file-icon">PGN</span>
        </div>
        <label className="field-label" htmlFor="pgn-input">Paste PGN notation</label>
        <textarea
          id="pgn-input"
          value={text}
          onChange={(e) => update(e.target.value)}
          placeholder={'[Event "Casual Game"]\n[White "Player 1"]\n[Black "Player 2"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 ...'}
          spellCheck={false}
        />
        <div className="input-footer"><span>{text.trim() ? `${text.trim().length.toLocaleString()} characters` : "PGN format · .pgn files supported"}</span><button className="text-button" onClick={() => update("")} disabled={!text}>Clear</button></div>
        <div className="or-divider"><span>OR</span></div>
        <label className="upload-button">
          <span className="upload-symbol">↑</span> Upload PGN file
          <input type="file" accept=".pgn" onChange={upload} hidden />
        </label>
      </section>

      <button className="free-board-button" type="button" onClick={onOpenBoard}><span className="free-board-icon">♟</span><span><strong>Open free analysis board</strong><small>Move pieces, try variations and explore positions</small></span><b>→</b></button>

      <section className="panel depth-panel">
        <div><p className="eyebrow">ENGINE SETTINGS</p><h3>Analysis depth</h3><p className="muted small">Higher depth takes longer but searches further.</p></div>
        <strong className="depth-value">{depth}</strong>
        <input aria-label="Analysis depth" type="range" min={8} max={22} step={1} value={depth} onChange={(e) => onDepthChange(Number(e.target.value))} />
        <div className="range-labels"><span>8 · Faster</span><span>22 · Deeper</span></div>
      </section>

      {errors.length > 0 && <section className="notice error-notice" role="alert"><strong>We couldn't read the PGN</strong>{errors.map((error) => <p key={error}>{error}</p>)}</section>}

      {games.length > 1 && <section className="panel game-picker"><p className="eyebrow">{games.length} GAMES FOUND</p><h3>Choose a game</h3><p className="muted small">Select which game you'd like to review.</p>{games.map((game, i) => <button key={`${game.white}-${game.black}-${i}`} className="game-option" onClick={() => onAnalyze(game)}><span className="game-number">{String(i + 1).padStart(2, "0")}</span><span className="game-names"><strong>{game.white} <i>vs</i> {game.black}</strong><small>{game.date || "Date not provided"} · {game.moves.length} half-moves</small></span><span className="game-result">{game.result}</span><span>›</span></button>)}</section>}
      {hasValidated && !errors.length && !games.length && <p className="notice error-notice" role="alert">No playable games were found in this PGN.</p>}

      <div className="bottom-hint">♟ &nbsp;Your games stay on this device. No account needed.</div>
      <button className="primary analyze-button" onClick={analyze} disabled={!text.trim()}>Analyze game <span>→</span></button>
    </main>
  );
}

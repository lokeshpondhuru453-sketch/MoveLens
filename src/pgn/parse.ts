import { Chess, type Move } from "chess.js";
import { splitGames } from "./split";

export interface ParsedGame {
  white: string;
  black: string;
  result: string;
  date: string;
  startFen: string;
  moves: Move[]; // each move has .before and .after FEN for the engine
}

export interface ParseResult {
  games: ParsedGame[];
  errors: string[];
}

export function parsePgn(text: string): ParseResult {
  const result: ParseResult = { games: [], errors: [] };
  const chunks = splitGames(text);
  if (chunks.length === 0) result.errors.push("Paste a PGN or upload a .pgn file.");

  chunks.forEach((chunk, i) => {
    try {
      const chess = new Chess();
      chess.loadPgn(chunk);
      const moves = chess.history({ verbose: true });
      if (moves.length === 0) throw new Error("No moves found.");
      const headers = chess.getHeaders();
      result.games.push({
        white: headers.White || "White",
        black: headers.Black || "Black",
        result: headers.Result || "*",
        date: headers.Date || "",
        startFen: moves[0]?.before ?? new Chess().fen(),
        moves,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      result.errors.push(`Game ${i + 1} could not be read: ${reason}`);
    }
  });
  return result;
}

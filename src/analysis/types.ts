import type { Move } from 'chess.js';
import type { MoveLabel } from './classification';

export interface EngineLine { multipv: number; scoreCp: number; mate: number | null; pv: string[]; }
export interface MoveAnalysis {
  ply: number; move: Move; label: MoveLabel; symbol: string;
  beforeCpWhite: number | null; afterCpWhite: number | null;
  beforeWin: number | null; afterWin: number | null; loss: number | null;
  bestMoveUci: string | null; bestMoveSan: string | null; bestLine: string[];
  opponentReply: string | null; explanation: string; openingName?: string; openingEco?: string;
}
export interface GameAnalysis {
  key: string; depth: number; completedAt: number; moves: MoveAnalysis[];
  whiteAccuracy: number; blackAccuracy: number;
  whiteRating: number | null; blackRating: number | null;
  counts: Record<MoveLabel, { white: number; black: number }>;
  phases: Record<'Opening'|'Middlegame'|'Endgame', { white: number | null; black: number | null }>;
  finalCpWhite: number | null; openingName: string | null; openingEco: string | null;
}
export interface AnalysisProgress { completed: number; total: number; depth: number; message: string; }

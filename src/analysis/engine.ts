import { Chess, type Move, type Square } from 'chess.js';
import { LABELS, LABEL_META, type MoveLabel } from './classification';
import type { AnalysisProgress, EngineLine, GameAnalysis, MoveAnalysis } from './types';
import { findOpening, loadOpeningDatabase } from './openings';

const CACHE_PREFIX = 'movelens-analysis-v2:';
const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function cacheKey(moves: Move[], depth: number) {
  return `${depth}:${moves[0]?.before ?? "startpos"}:${moves.map(m => `${m.from}${m.to}${m.promotion ?? ''}`).join(',')}`;
}
export function calculateWinPercent(cpWhite: number) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cpWhite)) - 1);
}
function scoreToWhite(line: EngineLine, fen: string): number {
  const side = fen.split(' ')[1];
  if (line.mate !== null) {
    const whiteWins = (line.mate > 0) === (side === 'w');
    return whiteWins ? 10000 : -10000;
  }
  const cp = line.scoreCp;
  return side === 'w' ? cp : -cp;
}
function material(chess: Chess, color: 'w'|'b') {
  return Object.values(chess.board()).flat().reduce((sum, piece) => sum + (piece?.color === color ? PIECE_VALUE[piece.type] : 0), 0);
}
function parseInfo(lines: string[], fen: string): EngineLine[] {
  const latest = new Map<number, EngineLine>();
  for (const line of lines) {
    if (!line.startsWith('info ') || !line.includes(' score ')) continue;
    const multipv = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
    const cp = line.match(/\bscore cp (-?\d+)/);
    const mate = line.match(/\bscore mate (-?\d+)/);
    const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) ?? [];
    if (!cp && !mate) continue;
    latest.set(multipv, { multipv, scoreCp: cp ? Number(cp[1]) : (Number(mate![1]) > 0 ? 10000 : -10000), mate: mate ? Number(mate[1]) : null, pv });
  }
  return [...latest.values()].sort((a,b)=>a.multipv-b.multipv);
}

class UciEngine {
  private worker: Worker;
  private ready: Promise<void>;
  private readyResolve!: () => void;
  private readyReject!: (error: Error) => void;
  private active: { resolve: (lines: string[]) => void; lines: string[] } | null = null;
  constructor() {
    this.worker = new Worker('/engine/stockfish-19-lite-single.js');
    this.ready = new Promise((resolve, reject) => { this.readyResolve = resolve; this.readyReject = reject; });
    this.worker.onmessage = event => {
      const line = String(event.data ?? '');
      if (line === 'uciok') this.worker.postMessage('isready');
      if (line === 'readyok') this.readyResolve();
      if (this.active) {
        this.active.lines.push(line);
        if (line.startsWith('bestmove ')) {
          const current = this.active; this.active = null; current.resolve(current.lines);
        }
      }
    };
    this.worker.onerror = () => { const error = new Error('Stockfish WebAssembly worker failed to load.'); this.readyReject(error); if (this.active) { const a=this.active; this.active=null; a.resolve(a.lines); } };
    this.worker.postMessage('uci');
  }
  async analyse(fen: string, depth: number, multiPv = 2, signal?: AbortSignal): Promise<EngineLine[]> {
    await this.ready;
    if (signal?.aborted) throw new DOMException('Analysis cancelled','AbortError');
    this.worker.postMessage('stop');
    this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
    this.worker.postMessage(`position fen ${fen}`);
    const lines = await new Promise<string[]>((resolve,reject) => {
      const timeout = setTimeout(() => { this.worker.postMessage('stop'); this.active=null; reject(new Error('Stockfish analysis timed out. Try a lower depth.')); }, 90000);
      const onAbort = () => { clearTimeout(timeout); this.worker.postMessage('stop'); this.active=null; reject(new DOMException('Analysis cancelled','AbortError')); };
      signal?.addEventListener('abort', onAbort, {once:true});
      this.active = { lines: [], resolve: result => { clearTimeout(timeout); signal?.removeEventListener('abort',onAbort); resolve(result); } };
      this.worker.postMessage(`go depth ${depth}`);
    });
    const parsed = parseInfo(lines, fen);
    if (!parsed.length) throw new Error('Stockfish returned no evaluation. Check the engine files and try again.');
    return parsed;
  }
  terminate() { this.worker.postMessage('stop'); this.worker.terminate(); }
}

export function classifyMove(args: { loss: number; isBest: boolean; great: boolean; book: boolean; brilliant: boolean; missedPunish: boolean }): MoveLabel {
  if (args.book) return 'Book';
  if (args.brilliant) return 'Brilliant';
  if (args.great) return 'Great';
  if (args.missedPunish && args.loss > 5) return 'Miss';
  if (args.isBest) return 'Best';
  if (args.loss <= 2) return 'Excellent';
  if (args.loss <= 5) return 'Good';
  if (args.loss <= 10) return 'Inaccuracy';
  if (args.loss <= 20) return 'Mistake';
  return 'Blunder';
}

// The estimate is intentionally tunable: accuracy is mapped to an approximate Elo-like
// number, not a FIDE rating. Change the slope/intercept here after validating against data.
export function calculateMoveAccuracy(loss: number): number {
  // The published coefficients produce 99.9999 at zero loss due to rounding;
  // treat a zero-loss move as perfect accuracy, then apply the requested formula.
  if (loss <= 0) return 100;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}


function nonPawnMaterial(chess: Chess, color: 'w'|'b') {
  return Object.values(chess.board()).flat().reduce((sum, piece) => sum + (piece?.color === color && piece.type !== 'p' && piece.type !== 'k' ? PIECE_VALUE[piece.type] : 0), 0);
}
function phaseAt(fen: string, ply: number): 'Opening'|'Middlegame'|'Endgame' {
  const chess = new Chess(fen);
  const lowMaterial = nonPawnMaterial(chess,'w') <= 13 && nonPawnMaterial(chess,'b') <= 13;
  if (lowMaterial) return 'Endgame';
  if (ply < 20) return 'Opening';
  return 'Middlegame';
}
export async function analyseGame(moves: Move[], depth: number, onProgress: (p: AnalysisProgress)=>void, signal: AbortSignal): Promise<GameAnalysis> {
  const key = cacheKey(moves, depth);
  try { const cached = localStorage.getItem(CACHE_PREFIX+key); if (cached) return JSON.parse(cached) as GameAnalysis; } catch { /* private mode or full storage */ }
  try { await loadOpeningDatabase(signal); } catch { /* Opening names are optional if the bundled catalogue is unavailable. */ }
  const engine = new UciEngine();
  const results: MoveAnalysis[] = [];
  const counts = Object.fromEntries(LABELS.map(l=>[l,{white:0,black:0}])) as GameAnalysis['counts'];
  const phaseAcc: Record<'Opening'|'Middlegame'|'Endgame',{w:number[];b:number[]}> = {Opening:{w:[],b:[]},Middlegame:{w:[],b:[]},Endgame:{w:[],b:[]}};
  let finalCpWhite: number | null = null;
  let finalOpening: {eco:string;name:string} | undefined;
  try {
    const replay = new Chess(moves[0]?.before);
    for (let i=0;i<moves.length;i++) {
      if (signal.aborted) throw new DOMException('Analysis cancelled','AbortError');
      const move = moves[i];
      const beforeFen = replay.fen();
      const mover = replay.turn();
      const beforeLines = await engine.analyse(beforeFen, depth, 2, signal);
      const best = beforeLines[0];
      const second = beforeLines[1];
      const beforeWhite = best ? scoreToWhite(best,beforeFen) : 0;
      const bestMoveUci = best?.pv[0] ?? null;
      const bestMoveSan = (() => { if (!bestMoveUci) return null; const c=new Chess(beforeFen); try { const m=c.move({from:bestMoveUci.slice(0,2) as Square,to:bestMoveUci.slice(2,4) as Square,promotion:bestMoveUci[4] as 'q'|'r'|'b'|'n'|undefined}); return m.san; } catch { return null; } })();
      const playedUci = `${move.from}${move.to}${move.promotion??''}`;
      const isBest = !!bestMoveUci && playedUci === bestMoveUci;
      replay.move({from:move.from,to:move.to,promotion:move.promotion});
      const afterFen = replay.fen();
      const afterLines = replay.isGameOver() ? [] : await engine.analyse(afterFen, depth, 1, signal);
      const afterWhite = afterLines[0] ? scoreToWhite(afterLines[0],afterFen) : (replay.isCheckmate() ? (mover==='w' ? 10000 : -10000) : replay.isStalemate() ? 0 : beforeWhite);
      finalCpWhite = afterWhite;
      const beforeMover = mover==='w'?calculateWinPercent(beforeWhite):100-calculateWinPercent(beforeWhite);
      const afterMover = mover==='w'?calculateWinPercent(afterWhite):100-calculateWinPercent(afterWhite);
      const loss = Math.max(0,beforeMover-afterMover);
      const secondWhite = second ? scoreToWhite(second,beforeFen) : beforeWhite;
      const secondMover = mover==='w'?calculateWinPercent(secondWhite):100-calculateWinPercent(secondWhite);
      const bestMover = mover==='w'?calculateWinPercent(beforeWhite):100-calculateWinPercent(beforeWhite);
      const great = Boolean(isBest && second && bestMover-secondMover>10);
      const opponent = mover === 'w' ? 'b' : 'w';
      const beforePosition = new Chess(beforeFen);
      const balanceBefore = material(beforePosition,mover) - material(beforePosition,opponent);
      const bestLinePosition = new Chess(beforeFen);
      for (const uci of best?.pv.slice(0,5) ?? []) {
        try { bestLinePosition.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,promotion:uci[4] as 'q'|'r'|'b'|'n'|undefined}); } catch { break; }
      }
      const balanceAfterBestLine = material(bestLinePosition,mover) - material(bestLinePosition,opponent);
      const brilliant = isBest && balanceBefore-balanceAfterBestLine>=2 && afterMover>=50;
      const opening = findOpening(afterFen);
      if (opening) finalOpening = opening;
      const book = !!opening;
      const missedPunish = i>0 && (results[i-1].loss??0)>5 && !isBest && bestMover-afterMover>5;
      const label = classifyMove({loss,isBest,great,book,brilliant,missedPunish});
      const meta=LABEL_META[label];
      const phase=phaseAt(beforeFen,i);
      const accuracy=calculateMoveAccuracy(loss);
      phaseAcc[phase][mover].push(accuracy);
      counts[label][mover==='w'?'white':'black']++;
      const bestLine = best?.pv.slice(0,5) ?? [];
      results.push({ply:i+1,move,label,symbol:meta.symbol,beforeCpWhite:beforeWhite,afterCpWhite:afterWhite,beforeWin:beforeMover,afterWin:afterMover,loss,bestMoveUci,bestMoveSan,bestLine,opponentReply:afterLines[0]?.pv[0]??null,openingName:opening?.name,openingEco:opening?.eco,explanation:isBest?`You played the engine's top move. It ${label==='Best'?'keeps the strongest continuation available':'maintains the position with a forcing line'}.`:`${move.san} changes your win chance by ${loss.toFixed(1)} points. The engine prefers ${bestMoveSan??'another continuation'}${bestLine.length?`, followed by ${bestLine.slice(1,4).join(' ')}`:''}.`});
      onProgress({completed:i+1,total:moves.length,depth,message:`Analysing move ${i+1} of ${moves.length} · ${label}`});
    }
    const sideAccuracy=(side:'white'|'black')=>{const arr=results.filter(r=>r.move.color===(side==='white'?'w':'b')).map(r=>calculateMoveAccuracy(r.loss??0));return arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:0;};
    const whiteAccuracy=sideAccuracy('white'),blackAccuracy=sideAccuracy('black');
    const avg=(arr:number[])=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
    const analysis:GameAnalysis={key,depth,completedAt:Date.now(),moves:results,whiteAccuracy,blackAccuracy,whiteRating:null,blackRating:null,counts,phases:{Opening:{white:avg(phaseAcc.Opening.w),black:avg(phaseAcc.Opening.b)},Middlegame:{white:avg(phaseAcc.Middlegame.w),black:avg(phaseAcc.Middlegame.b)},Endgame:{white:avg(phaseAcc.Endgame.w),black:avg(phaseAcc.Endgame.b)}},finalCpWhite,openingName:finalOpening?.name??null,openingEco:finalOpening?.eco??null};
    try { localStorage.setItem(CACHE_PREFIX+key,JSON.stringify(analysis)); } catch { /* cache is optional */ }
    return analysis;
  } finally { engine.terminate(); }
}

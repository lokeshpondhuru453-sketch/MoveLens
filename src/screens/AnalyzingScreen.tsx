import { useEffect, useState } from 'react';
import type { ParsedGame } from '../pgn/parse';
import { analyseGame } from '../analysis/engine';
import type { AnalysisProgress, GameAnalysis } from '../analysis/types';
interface Props { game: ParsedGame; depth: number; onComplete:(analysis:GameAnalysis)=>void; onCancel:()=>void; }
export default function AnalyzingScreen({game,depth,onComplete,onCancel}:Props){
 const [progress,setProgress]=useState<AnalysisProgress>({completed:0,total:game.moves.length,depth,message:'Preparing Stockfish…'});
 const [error,setError]=useState('');
 useEffect(()=>{const controller=new AbortController();analyseGame(game.moves,depth,setProgress,controller.signal).then(onComplete).catch(e=>{if(e?.name!=='AbortError')setError(e instanceof Error?e.message:'Engine analysis failed.');});return()=>controller.abort();},[game,depth,onComplete]);
 const percent=progress.total?Math.round(progress.completed/progress.total*100):0;
 return <main className="analysis-progress-screen"><div className="brand-mark">♞</div><p className="eyebrow">MOVE LENS · GAME ANALYSIS</p><h1>{error?'Analysis could not start':'Reading every move'}</h1><p className="muted">{error||'Stockfish is checking the position before and after each move. Keep this screen open while analysis runs.'}</p><section className="progress-panel"><div className="progress-heading"><strong>{progress.completed} / {progress.total} plies</strong><b>{percent}%</b></div><div className="progress-track"><i style={{width:`${percent}%`}}/></div><div className="progress-details"><span>Depth {depth}</span><span>{progress.message}</span></div></section>{error&&<p className="engine-error">Check that the Stockfish WASM files were copied into public/engine, then restart the dev server.</p>}<button className="cancel-analysis" onClick={onCancel}>{error?'Back to PGN':'Cancel analysis'}</button></main>;
}

import { useCallback, useState } from "react";
import ImportScreen from "./screens/ImportScreen";
import AnalysisBoard from "./screens/AnalysisBoard";
import GameReview from "./screens/GameReview";
import ReviewBoard from "./screens/ReviewBoard";
import AnalyzingScreen from "./screens/AnalyzingScreen";
import type { ParsedGame } from "./pgn/parse";
import type { GameAnalysis } from "./analysis/types";
type Screen="import"|"freeboard"|"analyzing"|"summary"|"review";
export default function App(){
 const [game,setGame]=useState<ParsedGame|null>(null);const [analysis,setAnalysis]=useState<GameAnalysis|null>(null);const [depth,setDepth]=useState(16);const [screen,setScreen]=useState<Screen>("import");const [reviewPly,setReviewPly]=useState(0);
 const complete=useCallback((result:GameAnalysis)=>{setAnalysis(result);setScreen("summary");},[]);
 if(screen==="freeboard")return <AnalysisBoard onBack={()=>setScreen(game?"summary":"import")} importedMoves={game?.moves.map(m=>m.san)??[]}/>;
 if(screen==="analyzing"&&game)return <AnalyzingScreen game={game} depth={depth} onComplete={complete} onCancel={()=>setScreen("import")}/>;
 if(screen==="summary"&&game&&analysis)return <GameReview game={game} analysis={analysis} onStart={(ply=0)=>{setReviewPly(ply);setScreen("review");}} onBack={()=>setScreen("import")}/>;
 if(screen==="review"&&game&&analysis)return <ReviewBoard game={game} analysis={analysis} initialPly={reviewPly} onBack={()=>setScreen("summary")}/>;
 return <ImportScreen depth={depth} onDepthChange={setDepth} onAnalyze={parsed=>{setGame(parsed);setAnalysis(null);setScreen("analyzing");}} onOpenBoard={()=>setScreen("freeboard")}/>;
}

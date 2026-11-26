import { useEffect, useState } from "react";
import { ArrowRight, Crown, Medal, Sparkles, Trophy, Zap } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useLearningStats } from "./LearningStats";

export interface RankedLearner { rank:number; name:string; xp:number; level:number; is_me:boolean }
export interface LeaderboardData { entries:RankedLearner[]; me:RankedLearner|null; total:number }

export function useLeaderboardData(version=0) {
  const {user}=useAuth();
  const {stats}=useLearningStats();
  const [board,setBoard]=useState<LeaderboardData|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    setError("");
    fetch("/api/community/leaderboard",{signal:controller.signal,credentials:"same-origin"})
      .then(async response=>{
        if(!response.ok)throw new Error("Could not load the leaderboard. Please retry.");
        const data=await response.json();
        if(!controller.signal.aborted)setBoard(data);
      }).catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[version,user?.id,stats?.xp]);
  return {board,error};
}

export function ordinal(rank:number) {
  const last=rank%100;
  return rank+(last>=11 && last<=13?"th":rank%10===1?"st":rank%10===2?"nd":rank%10===3?"rd":"th");
}
function initials(name:string) {
  const words=name.trim().split(/\s+/);
  return (words.length>1?words[0][0]+words[1][0]:name.slice(0,2)).toUpperCase();
}

export function LeaderboardStandings({board,error,onRetry}:{board:LeaderboardData|null;error:string;onRetry:()=>void}) {
  if(error)return <div role="alert" className="rounded-xl bg-amber-300/10 p-4 text-sm text-amber-100">{error} <button onClick={onRetry} className="ml-2 underline">Retry rankings</button></div>;
  if(!board)return <p role="status" className="py-8 text-center text-sm text-slate-400">Loading the champions…</p>;
  return <>
    {!board.entries.length ? <div className="podium-empty"><Trophy size={36} className="mx-auto mb-4 text-amber-300" aria-hidden="true"/><h3 className="font-semibold">The podium is waiting</h3><p className="mt-2 text-sm leading-6 text-slate-400">Choose a display name and start learning. Real learners will appear here as they join.</p></div>
    : <div aria-label="Top three learners" className={"podium-stage podium-stage--"+board.entries.length}>
      {board.entries.slice(0,3).map((entry,index)=>{
        const tone=entry.rank===1?"gold":entry.rank===2?"silver":"bronze";
        return <article key={index} className={"podium-spot podium-spot--"+index+" podium-tone--"+tone} aria-label={entry.name+", "+ordinal(entry.rank)+" place, "+entry.xp+" XP"}>
          <div className="podium-portrait">
            {entry.rank===1 && <Crown className="podium-crown" size={27} aria-hidden="true"/>}
            <div className="podium-avatar" aria-hidden="true">{initials(entry.name)}</div>
            <span className="podium-medal" aria-hidden="true"><Medal size={15}/></span>
          </div>
          <h3 className="podium-name">{entry.name}</h3>
          <p className="podium-xp">{entry.xp.toLocaleString()} XP</p>
          <p className="podium-level">Level {entry.level}{entry.is_me?" · You":""}</p>
          <div className="podium-platform">
            <span className="podium-place">{ordinal(entry.rank)}</span>
            <span className="podium-title">{entry.rank===1?"Champion":entry.rank===2?"Runner-up":entry.rank===3?"Bronze":"Finalist"}</span>
          </div>
        </article>;
      })}
    </div>}
    {board.me ? <section aria-label="Your leaderboard rank" className="personal-standing">
      <div className="personal-standing-place"><Medal size={19} aria-hidden="true"/><strong>{ordinal(board.me.rank)}</strong></div>
      <div className="min-w-0 flex-1"><p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-pink-300">Your standing</p><p className="break-words font-semibold">{board.me.name}</p></div>
      <div className="shrink-0 text-right"><p className="font-semibold text-pink-200"><Zap className="mr-1 inline" size={14} aria-hidden="true"/>{board.me.xp.toLocaleString()} XP</p><p className="mt-1 text-xs text-slate-400">Level {board.me.level}</p></div>
    </section> : <p className="mt-4 text-center text-xs leading-6 text-slate-400">Sign in and choose your display name to see your own standing.</p>}
    <p className="mt-4 text-center text-[11px] leading-6 text-slate-400">{board.total} learners ranked · Equal XP shares a place</p>
  </>;
}

export default function LeaderboardPreview({onOpen}:{onOpen:()=>void}) {
  const [version,setVersion]=useState(0);
  const {board,error}=useLeaderboardData(version);
  return <section aria-label="Home leaderboard" className="home-leaderboard">
    <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
      <div><p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.18em] text-amber-200"><Sparkles size={14} aria-hidden="true"/>Quest champions</p><h2 className="text-xl font-semibold">The leaderboard</h2></div>
      <button onClick={onOpen} className="inline-flex items-center gap-1 rounded-lg px-1 py-2 text-xs font-semibold text-pink-300">View leaderboard<ArrowRight size={14} aria-hidden="true"/></button>
    </div>
    <LeaderboardStandings board={board} error={error} onRetry={()=>setVersion(value=>value+1)}/>
  </section>;
}

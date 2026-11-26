import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { LeaderboardStandings, useLeaderboardData } from "./LeaderboardPodium";
import { useAuth } from "./AuthProvider";
import { useLearningStats } from "./LearningStats";

export default function Leaderboard() {
  const {user,openAuth}=useAuth();
  const {stats,error:statsError,refresh}=useLearningStats();
  const [version,setVersion]=useState(0);
  const {board,error}=useLeaderboardData(version);
  const [alias,setAlias]=useState("");
  const [initialized,setInitialized]=useState(false);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    if(stats && !initialized){setAlias(stats.profile.alias);setInitialized(true);}
  },[stats,initialized]);
  async function save(event:FormEvent) {
    event.preventDefault();
    if(!user)return;
    setSaving(true);setMessage("");
    try{
      const response=await fetch("/api/community/profile",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({owner_id:user.id,alias}),signal:AbortSignal.timeout(10000),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(typeof data.detail==="string"?data.detail:"Profile could not be saved.");
      setMessage("Display name saved.");refresh();setVersion(value=>value+1);
    }catch(error){setMessage(error instanceof Error?error.message:"Please retry.");}
    finally{setSaving(false);}
  }
  return <>
    <p className="text-xs font-bold uppercase tracking-widest text-pink-300">Community</p>
    <h1 className="mb-3 mt-3 text-3xl font-bold sm:text-4xl">The CodeQuest leaderboard</h1>
    <p className="mb-7 max-w-2xl text-sm leading-7 text-slate-400">All-time lesson and coding XP. Equal XP shares a rank. Learn at your own pace; asking for help is part of learning.</p>
    <button onClick={()=>setVersion(value=>value+1)} className="mb-6 rounded-xl border border-white/15 px-4 py-2.5 text-sm text-pink-300">Refresh rankings</button>
    <section aria-label="Leaderboard standings" className="mb-7 rounded-3xl border border-violet-300/20 bg-[#21162e] p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Quest champions</h2>
      <LeaderboardStandings board={board} error={error} onRetry={()=>setVersion(value=>value+1)}/>
    </section>
    <section aria-label="Display name settings" className="mb-7 rounded-3xl border border-white/10 bg-[#21162e] p-5 sm:p-7">
      <h2 className="text-lg font-semibold">Your display name</h2>
      {!user?<p className="mt-3 text-sm leading-7 text-slate-300">Create an account and choose your display name to receive a rank automatically. <button onClick={openAuth} className="font-semibold text-pink-300">Sign in to join</button></p>
      : statsError?<p role="alert" className="mt-3 text-amber-200">{statsError} <button onClick={refresh} className="underline">Retry profile</button></p>
      : !initialized?<p role="status" className="mt-3">Loading your display name…</p>
      : <form onSubmit={save} className="mt-4 space-y-4">
        <label className="block text-sm">Leaderboard display name<input aria-label="Leaderboard display name" value={alias} onChange={event=>setAlias(event.target.value)} minLength={2} maxLength={24} required disabled={saving} className="mt-2 block w-full max-w-md rounded-xl border border-white/15 bg-[#120d20] px-4 py-3"/></label>
        <p className="text-xs leading-6 text-slate-400">The leaderboard is enabled automatically for accounts with a chosen display name. Your email and sign-in name are not used in the public rankings.</p>
        <button disabled={saving} className="rounded-xl bg-pink-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-40">{saving?"Saving…":"Save display name"}</button>
        {message && <p role="status" className="text-sm text-amber-100">{message}</p>}
      </form>}
    </section>
  </>;
}

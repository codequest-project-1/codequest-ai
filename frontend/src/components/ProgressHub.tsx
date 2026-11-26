import { useEffect, useState } from "react";
import { Flame, Target, Award } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useLearningStats } from "./LearningStats";

export default function ProgressHub({onWeekly,compact=false,onDetails}:{onWeekly:()=>void;compact?:boolean;onDetails?:()=>void}) {
  const {user,openAuth}=useAuth();
  const {stats,error,refresh}=useLearningStats();
  const [weekly,setWeekly]=useState<{challenge:{title:string};next_week:string}|null>(null);
  const [weeklyError,setWeeklyError]=useState("");
  const [weeklyVersion,setWeeklyVersion]=useState(0);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),10000);
    setWeeklyError("");
    fetch("/api/practice/weekly",{signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw new Error();
        const data=await response.json();
        if(active)setWeekly(data);
      }).catch(()=>{if(active)setWeeklyError("Could not load this week's quest.");})
      .finally(()=>window.clearTimeout(timeout));
    return ()=>{active=false;window.clearTimeout(timeout);controller.abort();};
  },[weeklyVersion]);
  const weeklyStatus=weeklyError ? <p role="alert" className="my-2 text-sm text-amber-200">{weeklyError} <button onClick={()=>setWeeklyVersion(value=>value+1)} className="underline">Retry weekly quest</button></p> : !weekly ? <p role="status" className="my-2 text-sm text-slate-400">Loading this week's quest…</p> : null;
  if(compact)return <>
    <section aria-label="Personal learning progress" className="min-w-0 rounded-3xl border border-pink-300/20 bg-[#21162e] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Your learning rhythm</h2><button onClick={onDetails} className="py-2 text-xs font-semibold text-pink-300">View progress →</button></div>
      {!user ? <p className="mt-3 text-sm leading-6 text-slate-400">Sign in to track daily goals, streaks and chapter mastery. <button onClick={openAuth} className="text-pink-300">Create an account for rewards</button></p>
      : error ? <p role="alert" className="mt-3 text-sm text-amber-200">{error} <button onClick={refresh} className="underline">Retry learning totals</button></p>
      : !stats ? <p role="status" className="mt-3 text-sm text-slate-400">Loading your learning summary…</p>
      : <><div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-amber-300/5 p-3"><Flame size={18} className="mb-1 text-amber-300"/><strong>{stats.streak} day{stats.streak===1?"":"s"}</strong><p className="mt-1 text-xs text-slate-400">Streak · Best {stats.longest_streak}</p></div>
        <div className="rounded-xl bg-violet-300/5 p-3"><Award size={18} className="mb-1 text-violet-300"/><strong>{stats.chapters.filter(chapter=>chapter.mastered).length} / {stats.chapters.length}</strong><p className="mt-1 text-xs text-slate-400">Chapters mastered</p></div>
      </div><p className="mt-3 flex items-center gap-2 text-sm font-semibold text-pink-200"><Target size={16}/>{stats.daily_goal.done?"Daily goal complete":"Your daily goal"}</p><p className="mt-1 text-xs leading-5 text-slate-400">{stats.daily_goal.description}</p></>}
    </section>
    <section aria-label="Home weekly quest" className="flex min-w-0 flex-col items-start rounded-3xl border border-violet-300/20 bg-violet-300/5 p-5">
      <p className="text-xs uppercase tracking-widest text-violet-300">Weekly quest</p><h2 className="mt-3 text-xl font-semibold">{weekly?.challenge.title || "Your weekly challenge"}</h2>
      {weeklyStatus}
      <p className="mb-4 mt-2 text-sm leading-6 text-slate-400">A fresh coding challenge. Earn up to 30 XP once per quest.</p>
      <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-3"><p className="text-xs leading-5 text-slate-400">{weekly ? "Next: "+weekly.next_week : "Every Monday"}<br/>Midnight IST</p><button onClick={onWeekly} className="rounded-xl bg-violet-300 px-4 py-2 text-sm font-semibold text-slate-950">Start weekly quest</button></div>
    </section>
  </>;
  return <section aria-label="Personal learning progress" className="my-8 space-y-5">
    <div className="rounded-3xl border border-pink-300/20 bg-[#21162e] p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Your learning rhythm</h2>
      {!user ? <p className="mt-3 text-sm leading-7 text-slate-300">Sign in to earn coding XP, track chapter mastery and build a learning streak. Guest lesson progress stays separate. <button onClick={openAuth} className="font-semibold text-pink-300">Create an account for rewards</button></p>
      : error ? <p role="alert" className="mt-3 text-amber-200">{error} <button onClick={refresh} className="underline">Retry learning totals</button></p>
      : !stats ? <p role="status" className="mt-3 text-slate-400">Loading your learning summary…</p>
      : <>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div><Flame className="mb-2 text-amber-300" size={22}/><p className="text-2xl font-bold">{stats.streak} day{stats.streak===1?"":"s"}</p><p className="text-sm text-slate-400">Current streak · Best {stats.longest_streak}</p></div>
          <div><Target className="mb-2 text-pink-300" size={22}/><p className="font-semibold">{stats.daily_goal.done?"Daily goal complete":"Your daily goal"}</p><p className="mt-1 text-sm leading-6 text-slate-400">{stats.daily_goal.description}</p></div>
          <div><Award className="mb-2 text-violet-300" size={22}/><p className="text-2xl font-bold">{stats.chapters.filter(chapter=>chapter.mastered).length} / {stats.chapters.length}</p><p className="text-sm text-slate-400">Chapter mastery badges</p></div>
        </div>
        <p className="mt-5 text-xs leading-6 text-slate-400">Goals reset at midnight IST. Checking code counts as practice, even when you are still learning from errors. Repeat checks maintain your habit without extra XP.</p>
        <h3 className="mb-3 mt-6 border-t border-white/10 pt-5 font-semibold">Coding exercises completed</h3>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <span><strong className="text-pink-300">{stats.independent_solves}</strong> without CodeQuest hints</span>
          <span><strong className="text-violet-300">{stats.assisted_solves}</strong> with hints</span>
          <span><strong className="text-amber-200">{stats.reference_solves}</strong> with reference support</span>
        </div>
        <p className="mt-3 text-xs text-slate-400">{stats.lesson_xp} lesson XP · {stats.coding_xp} coding XP</p>
        <details open className="mt-6">
        <summary className="mb-3 cursor-pointer font-semibold text-pink-300">View chapter mastery</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          {stats.chapters.map(chapter=><div key={chapter.id} className={"rounded-xl border p-3 "+(chapter.mastered?"border-amber-300/30 bg-amber-300/5":"border-white/10")}>
            <p className="text-sm font-semibold">{chapter.mastered?"★ ":""}{chapter.title}</p>
            <p className="mt-1 text-xs leading-6 text-slate-400">{chapter.solved}/{chapter.total} coding exercises checked successfully · {chapter.mastered?"Badge earned":"Read, pass MCQs and solve both exercises"}</p>
          </div>)}
        </div>
        </details>
        {stats.chapters.some(chapter=>chapter.revisit) && <p className="mt-5 text-sm leading-7 text-slate-300"><strong>Worth revisiting:</strong> {stats.chapters.filter(chapter=>chapter.revisit).slice(0,3).map(chapter=>chapter.title).join(", ")}. Review the idea and try a fresh problem without looking at the reference.</p>}
      </>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-violet-300/20 bg-violet-300/5 p-5 sm:p-7">
      <div><p className="text-xs uppercase tracking-widest text-violet-300">Weekly quest</p><h2 className="mt-2 text-xl font-semibold">{weekly?.challenge.title || "Your weekly challenge"}</h2>{weeklyStatus}<p className="mt-2 text-sm text-slate-400">Up to 30 XP once per quest. {weekly ? "Next quest: "+weekly.next_week+", midnight IST." : "Quests rotate every Monday in IST."}</p></div>
      <button onClick={onWeekly} className="rounded-xl bg-violet-300 px-5 py-3 font-semibold text-slate-950">Start weekly quest</button>
    </div>
    <section aria-label="How progress works" className="rounded-3xl border border-white/10 bg-[#21162e] p-5 sm:p-7">
      <h2 className="text-xl font-semibold">How your progress works</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div><h3 className="font-semibold text-pink-200">Daily goals & streaks</h3><p className="mt-2 text-sm leading-7 text-slate-400">Complete a chapter or check a program to meet your daily goal. A returned code check counts even when the program has errors. Practise on consecutive days to build your streak; days reset at midnight in India.</p></div>
        <div><h3 className="font-semibold text-violet-200">Chapter mastery</h3><p className="mt-2 text-sm leading-7 text-slate-400">Read the chapter, pass its checkpoint and solve both coding exercises to earn its mastery badge. Hints and reference support still count toward learning completion.</p></div>
        <div><h3 className="font-semibold text-pink-200">Coding XP</h3><p className="mt-2 text-sm leading-7 text-slate-400">The first successful three-case check awards 30 XP without CodeQuest help, 25 XP after hints, or 5 XP after reference support. That first award is final. Repeating a solved exercise builds your habit without adding XP.</p></div>
        <div><h3 className="font-semibold text-amber-200">Lessons & levels</h3><p className="mt-2 text-sm leading-7 text-slate-400">Finish reading and both checkpoint questions to earn 40 XP per chapter. Every 80 XP advances your level. Your account saves lesson and coding XP together; guest progress stays in this browser.</p></div>
      </div>
    </section>
  </section>;
}

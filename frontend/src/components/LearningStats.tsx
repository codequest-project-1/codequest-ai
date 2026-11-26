import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "./AuthProvider";

export interface LearningSummary {
  xp: number; level: number; level_xp: number; coding_xp: number; lesson_xp: number;
  independent_solves: number; assisted_solves: number; reference_solves: number;
  streak: number; longest_streak: number;
  daily_goal: { day: string; done: boolean; description: string; timezone: string };
  chapters: { id: string; title: string; solved: number; total: number; mastered: boolean; revisit: boolean }[];
  profile: { alias: string; visible: number | boolean };
}
const Context = createContext<{
  stats: LearningSummary | null; error: string; refresh: () => void; headers: Record<string,string>;
}>({ stats:null, error:"", refresh:()=>{}, headers:{} });
export const useLearningStats = () => useContext(Context);

export function LearningStatsProvider({children}:{children:ReactNode}) {
  const {user} = useAuth();
  const [stats,setStats] = useState<LearningSummary|null>(null);
  const [error,setError] = useState("");
  const [version,setVersion] = useState(0);
  const refresh = useCallback(()=>setVersion(value=>value+1),[]);
  const headers = useMemo<Record<string,string>>(()=>{
    const result:Record<string,string> = {};
    if(user) result["X-CodeQuest-Owner"] = user.id;
    return result;
  },[user?.id]);
  useEffect(()=>{
    if(!user)return;
    const update=()=>{if(document.visibilityState==="visible")refresh();};
    window.addEventListener("focus",update);
    document.addEventListener("visibilitychange",update);
    const timer=window.setInterval(update,60000);
    return ()=>{
      window.removeEventListener("focus",update);
      document.removeEventListener("visibilitychange",update);
      window.clearInterval(timer);
    };
  },[user?.id,refresh]);
  useEffect(()=>{
    if(!user) return;
    const controller=new AbortController();
    fetch("/api/community/me",{signal:controller.signal,credentials:"same-origin"})
      .then(async response=>{
        if(!response.ok) throw new Error("Could not load your learning totals. Retry when the backend is available.");
        const data=await response.json();
        if(!controller.signal.aborted){setStats(data);setError("");}
      })
      .catch(error=>{if(!controller.signal.aborted)setError(error.message);});
    return ()=>controller.abort();
  },[user?.id,version]);
  return <Context.Provider value={{stats,error,refresh,headers}}>{children}</Context.Provider>;
}

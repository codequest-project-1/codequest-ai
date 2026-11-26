import { Trophy, LockKeyhole, Sparkles } from "lucide-react";
import { getRewards } from "../lib/progress";
import type { Progress } from "../lib/progress";
import { useLearningStats } from "./LearningStats";
import { useAuth } from "./AuthProvider";

export default function RewardsPanel({ progress, compact = false }: { progress: Progress; compact?: boolean }) {
  const {user} = useAuth();
  const {stats} = useLearningStats();
  const base = getRewards(progress);
  const reward = user && stats ? {...base,xp:stats.xp,level:stats.level,levelXp:stats.level_xp} : base;
  return (
    <section
      aria-label="Rewards and badges"
      className={`${compact ? "min-w-0 compact-rewards" : "my-8"} rounded-3xl border border-violet-300/20 bg-gradient-to-br from-violet-400/10 to-pink-300/5 p-5 sm:p-7`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-violet-300">
            Your quest log
          </p>
          <h2 className="mt-2 flex items-center gap-2 text-xl font-semibold">
            <Trophy size={20} className="text-amber-300" />
            {compact ? "Your XP & achievements" : "Every mission moves you forward"}
          </h2>
        </div>
        <span className="rounded-xl border border-pink-300/25 bg-pink-300/10 px-4 py-3 font-semibold text-pink-200">
          Level {reward.level} · {reward.xp} XP
        </span>
      </div>
      <div className="mb-6">
        <div className="mb-2 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>
            {reward.levelXp} / 80 XP toward level {reward.level + 1}
          </span>
          <span>+40 XP per mission{user?" · Coding XP also counts":""}</span>
        </div>
        <progress
          aria-label="XP toward next level"
          value={reward.levelXp}
          max={80}
          className="h-2 w-full accent-pink-300"
        />
      </div>
      <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {reward.badges.map((badge) => (
          <article
            key={badge.id}
            className={`rounded-2xl border p-4 ${badge.earned ? "border-amber-300/25 bg-amber-300/5" : "border-white/10 bg-[#120d20]/40"}`}
          >
            {badge.earned ? (
              <Sparkles size={20} className="mb-3 text-amber-300" />
            ) : (
              <LockKeyhole size={20} className="mb-3 text-slate-400" />
            )}
            <h3 className="font-semibold">{badge.title}</h3>
            {!compact && <p className="mt-2 text-xs leading-6 text-slate-400">
              {badge.detail}
            </p>}
            <p
              className={`mt-2 text-xs ${badge.earned ? "text-amber-200" : "text-slate-400"}`}
            >
              {badge.earned ? "Badge earned" : "Not earned yet"}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

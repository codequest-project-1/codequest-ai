import { lazy, Suspense, useEffect, useState } from "react";
import { BookOpen, Check, Code2, Compass, Home, CalendarDays, ChartNoAxesCombined } from "lucide-react";
import { lessons } from "./data/lessons";
import type { Lesson } from "./data/lessons";
import {
  getRewards,
  isUnlocked,
  isComplete,
  readProgress,
  STORAGE_KEY,
} from "./lib/progress";
import type { Progress } from "./lib/progress";
import TracePanel from "./components/TracePanel";
import RewardsPanel from "./components/RewardsPanel";
import { LearningStatsProvider, useLearningStats } from "./components/LearningStats";
import ProgressHub from "./components/ProgressHub";
import Leaderboard from "./components/Leaderboard";
import LeaderboardPreview from "./components/LeaderboardPodium";
const CodeWorkspace = lazy(() => import("./components/CodeWorkspace"));
import { accountRequest, useAuth } from "./components/AuthProvider";

const panel = "rounded-3xl border border-white/10 bg-[#21162e]/90 p-6 sm:p-8";
const primary =
  "rounded-xl bg-pink-300 px-5 py-3 font-semibold text-slate-950 hover:bg-pink-200 disabled:cursor-not-allowed disabled:opacity-40";

export default function App() {
  const { user } = useAuth();
  return <LearningStatsProvider key={user?.id || "guest"}><LearningApp /></LearningStatsProvider>;
}

function LearningApp() {
  const { user, openAuth, signout } = useAuth();
  const { stats, refresh: refreshStats } = useLearningStats();
  const [page, setPage] = useState<"home" | "path" | "lesson" | "practice" | "leaderboard" | "weekly" | "progress">(
    "home",
  );
  const [selected, setSelected] = useState(lessons[0].id);
  const [progress, setProgress] = useState<Progress>(() =>
    user ? {} : readProgress(),
  );
  const [ready, setReady] = useState(!user);
  const [syncError, setSyncError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!user) return;
    let active = true;
    accountRequest("progress")
      .then((data) => {
        if (active) {
          setProgress(data);
          setReady(true);
          setSyncError("");
        }
      })
      .catch(() => {
        if (active)
          setSyncError(
            "Could not load account progress. Check the backend connection or sign in again.",
          );
      });
    return () => {
      active = false;
    };
  }, [user, reload]);
  const [storageError, setStorageError] = useState(false);
  const completed = lessons.filter((l) => isComplete(l.id, progress)).length;
  const localRewards = getRewards(progress);
  const rewards = user && stats ? {...localRewards,xp:stats.xp,level:stats.level,levelXp:stats.level_xp} : localRewards;
  const lesson = lessons.find((l) => l.id === selected)!;
  const next = lessons.find((l) => !isComplete(l.id, progress)) || lessons[0];
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [progress, user]);
  function open(id: string) {
    if (!isUnlocked(id, progress)) {
      setSyncError("Complete the previous mission to unlock this lesson.");
      return;
    }
    setSelected(id);
    setPage("lesson");
    window.scrollTo(0, 0);
  }
  function update(
    id: string,
    read: boolean,
    question?: number,
    answer?: number,
  ) {
    if (user) {
      accountRequest("progress", { lesson_id: id, read, question, answer })
        .then(() => {
          applyUpdate(id, read, question);
          refreshStats();
          setSyncError("");
        })
        .catch(() =>
          setSyncError(
            "That progress update was not saved. Check the connection and retry the lesson checkpoint or answer.",
          ),
        );
      return;
    }
    applyUpdate(id, read, question);
  }
  function applyUpdate(id: string, read: boolean, question?: number) {
    setProgress((previous) => {
      const old = previous[id] || { read: false, passed: [] };
      return {
        ...previous,
        [id]: {
          read: old.read || read,
          passed:
            question === undefined
              ? old.passed
              : [...new Set([...old.passed, question])],
        },
      };
    });
  }
  const navigation = (
    <nav
      aria-label="Main navigation"
      className="flex flex-wrap gap-2 lg:flex-col"
    >
      {(
        [
          { id: "home", label: "Home base", Icon: Home },
          { id: "path", label: "Learning path", Icon: Compass },
          { id: "practice", label: "Practice lab", Icon: Code2 },
          { id: "progress", label: "My progress", Icon: ChartNoAxesCombined },
          { id: "weekly", label: "Weekly quest", Icon: CalendarDays },
        ] as const
      ).map(({ id, label, Icon }) => (
        <button
          key={id}
          aria-current={page === id ? "page" : undefined}
          onClick={() => { setPage(id); window.scrollTo(0, 0); }}
          className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${page === id || (page === "lesson" && id === "path") ? "bg-pink-300/10 text-pink-200" : "text-slate-400 hover:bg-white/5"}`}
        >
          <Icon size={17} />
          {label}
        </button>
      ))}
    </nav>
  );
  return (
    <main className="game-shell min-h-screen bg-[#120d20] text-slate-100">
      <a className="skip-link" href="#main-content">Skip to learning content</a>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#120d20]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <button
            onClick={() => setPage("home")}
            className="flex items-center gap-3"
            aria-label="CodeQuest AI home"
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-300 text-slate-950">
              <Code2 />
            </span>
            <span className="text-lg font-bold">
              CodeQuest<span className="text-pink-300">AI</span>
            </span>
          </button>
          <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
            {user ? (
              <>
                <span className="max-w-32 truncate text-pink-200">
                  {user.name}
                </span>
                <button
                  onClick={() => void signout()}
                  className="text-slate-300"
                >
                  Sign out
                </button>
              </>
            ) : (
              <button
                onClick={openAuth}
                className="rounded-xl bg-pink-300/10 px-4 py-2 text-pink-200"
              >
                Sign in / Sign up
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1440px]">
        <aside className="hidden w-60 shrink-0 border-r border-white/10 p-5 lg:block">
          <p className="mb-4 text-xs uppercase tracking-widest text-slate-400">
            Your journey
          </p>
          {navigation}
          <div className="mt-8 rounded-2xl border border-violet-400/20 bg-violet-400/10 p-4">
            <p className="font-semibold">
              Level {rewards.level} · {rewards.xp} XP
            </p>
            <p className="mt-2 text-sm text-slate-400">
              {completed} of {lessons.length} missions complete
            </p>
            <progress
              aria-label="Level progress"
              className="mt-4 h-2 w-full accent-pink-300"
              value={rewards.levelXp}
              max={80}
            />
            <p className="mt-2 text-xs text-violet-200">
              {80 - rewards.levelXp} XP to level {rewards.level + 1}
            </p>
          </div>
          <p className="mt-6 text-xs leading-6 text-slate-400">
            Explore the Practice lab for Python challenges and contextual tutor
            help.
          </p>
        </aside>
        <section id="main-content" aria-label="Learning content" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-24 px-4 py-6 outline-none sm:px-8 lg:px-10">
          <div className="mb-6 lg:hidden">{navigation}</div>
          <p className="mb-6 text-xs text-slate-400">
            {user
              ? "Account learning · Progress saved to your account"
              : storageError
                ? "Browser storage is unavailable. Progress lasts for this visit only."
                : "Guest learning · Progress saved on this browser only"}
          </p>
          {syncError && (
            <p
              role="alert"
              className="mb-5 rounded-xl bg-amber-300/10 p-4 text-sm text-amber-100"
            >
              {syncError}
              {!ready && (
                <button
                  onClick={() => setReload(reload + 1)}
                  className="ml-3 underline"
                >
                  Retry loading
                </button>
              )}
            </p>
          )}
          {!ready ? (
            <p role="status">Loading your account progress…</p>
          ) : page === "leaderboard" ? (
            <Leaderboard />
          ) : page === "progress" ? (
            <>
              <p className="text-xs font-bold uppercase tracking-widest text-pink-300">Your learning dashboard</p>
              <h1 className="mt-3 text-3xl font-bold">See how far you have come.</h1>
              <p className="mt-3 max-w-2xl leading-7 text-slate-400">Understand your daily habits, coding achievements and chapter mastery. Each small practice session helps you build confidence.</p>
              <ProgressHub onWeekly={() => {setPage("weekly");window.scrollTo(0,0);}} />
              <RewardsPanel progress={progress} />
            </>
          ) : page === "practice" || page === "weekly" ? (
            <Suspense fallback={<p>Opening the practice lab…</p>}>
              <CodeWorkspace key={page} weekly={page === "weekly"} />
            </Suspense>
          ) : page === "lesson" ? (
            <LessonView
              key={lesson.id}
              lesson={lesson}
              progress={progress}
              update={update}
              back={() => setPage("path")}
              open={open}
            />
          ) : (
            <>
              <div className={`${page === "home" ? "game-hero" : ""} flex flex-col justify-between gap-5 lg:flex-row lg:items-center`}>
              <div className="min-w-0">
              <p className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-pink-300">
                {page === "home"
                  ? "Your next chapter starts here"
                  : "One concept at a time"}
              </p>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {page === "home"
                  ? "Small steps. Real understanding."
                  : "Your Python learning path"}
              </h1>
              {page === "home" && <p className="mt-3 text-sm leading-6 text-slate-400">
                {completed === lessons.length ? "Revisit a mission" : "Up next"}
                {": "}<span className="font-semibold text-pink-100">{next.title}</span>
                <span className="mx-2 text-slate-600">·</span>{next.minutes} min
              </p>}
              </div>
              {page === "home" && <button
                className={`${primary} shrink-0 self-start lg:self-center`}
                onClick={() => open(next.id)}
              >
                {completed === lessons.length ? "Review the foundations" : "Continue learning"}
              </button>}
              </div>
              {page !== "home" && (
              <p className="mt-3 max-w-2xl leading-7 text-slate-400">
                Learn the idea, read a worked example, then check your
                understanding. Take your time: every mission is available to
                explore as you unlock the path. Finish each mission to earn 40
                XP and unlock the next.
              </p>
              )}
              {page === "home" && (
                <div className="home-overview my-6 grid items-stretch gap-4 xl:grid-cols-2">
                <RewardsPanel progress={progress} compact />
                <LeaderboardPreview onOpen={() => {setPage("leaderboard");window.scrollTo(0,0);}} />
                <ProgressHub compact onDetails={() => {setPage("progress");window.scrollTo(0,0);}} onWeekly={() => {setPage("weekly");window.scrollTo(0,0);}} />
                </div>
              )}
              {page !== "home" && <RewardsPanel progress={progress} />}
              {page !== "home" && <>
              <div className="my-7 flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  Twelve missions. Build your Python foundation.
                </h2>
                <span className="text-xs text-pink-300">
                  {completed}/{lessons.length} complete
                </span>
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                {lessons.map((item, i) => {
                  const done = isComplete(item.id, progress);
                  const available = isUnlocked(item.id, progress);
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col rounded-2xl border border-white/10 bg-[#21162e] p-5"
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-pink-300/10 font-bold text-pink-300">
                          {done ? <Check size={20} /> : String(i + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`text-xs ${done ? "text-emerald-300" : "text-slate-400"}`}
                        >
                          {done
                            ? "Complete"
                            : progress[item.id]
                              ? "In progress"
                              : available
                                ? "Ready to explore"
                                : "Locked"}{" "}
                          · {item.minutes} min
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold">{item.title}</h3>
                      <p className="mb-5 mt-2 flex-1 text-sm leading-6 text-slate-400">
                        {item.subtitle}
                      </p>
                      <button
                        disabled={!available}
                        className="self-start text-sm font-semibold text-pink-300 hover:text-pink-100 disabled:cursor-not-allowed disabled:text-slate-500"
                        onClick={() => open(item.id)}
                      >
                        {done
                          ? "Review mission"
                          : available
                            ? "Open mission"
                            : `Complete mission ${i} to unlock`}
                      </button>
                    </article>
                  );
                })}
              </div>
              </>}
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function LessonView({
  lesson,
  progress,
  update,
  back,
  open,
}: {
  lesson: Lesson;
  progress: Progress;
  update: (
    id: string,
    read: boolean,
    question?: number,
    answer?: number,
  ) => void;
  back: () => void;
  open: (id: string) => void;
}) {
  const [tab, setTab] = useState("learn");
  const done = isComplete(lesson.id, progress);
  const index = lessons.indexOf(lesson);
  return (
    <>
      <button onClick={back} className="mb-5 text-sm text-pink-300">
        ← All missions
      </button>
      <p className="text-xs uppercase tracking-widest text-pink-300">
        Mission {String(index + 1).padStart(2, "0")} · {lesson.minutes} minutes
      </p>
      <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{lesson.title}</h1>
      <p className="mb-7 mt-3 max-w-2xl leading-7 text-slate-400">
        {lesson.objective}
      </p>
      <div
        className="mb-6 flex flex-wrap gap-2"
        role="group"
        aria-label="Lesson sections"
      >
        {[
          "learn",
          "quiz",
          "code",
          ...(lesson.visualizable
            ? ["visualize"]
            : []),
        ].map((name) => (
          <button
            key={name}
            aria-pressed={tab === name}
            disabled={name === "code" && !done}
            title={name === "code" && !done ? "Read the lesson and pass the checkpoint to open chapter coding." : undefined}
            onClick={() => setTab(name)}
            className={`rounded-xl border px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-40 ${tab === name ? "border-pink-300/40 bg-pink-300/10 text-pink-200" : "border-white/10 text-slate-400"}`}
          >
            {name === "learn"
              ? "1 · Learn & explore"
              : name === "quiz"
                ? "2 · Checkpoint"
                : name === "code"
                  ? "3 · Write code"
                : "Visualize code"}
          </button>
        ))}
      </div>
      {tab === "learn" && (
        <article className={panel}>
          <div className="mb-6 flex items-center gap-3 text-pink-300">
            <BookOpen size={20} />
            <h2 className="text-xl font-semibold text-white">The core idea</h2>
          </div>
          <div className="space-y-4">
            {lesson.paragraphs.map((p) => (
              <p key={p} className="leading-8 text-slate-300">
                {p}
              </p>
            ))}
          </div>
          <h3 className="mb-3 mt-8 font-semibold">A worked example</h3>
          <CodeBlock code={lesson.code} />
          <div className="my-4 rounded-xl border border-emerald-300/20 bg-emerald-300/5 p-4">
            <p className="mb-2 text-xs uppercase tracking-widest text-emerald-300">
              Expected output
            </p>
            <pre className="font-mono text-sm">{lesson.output}</pre>
          </div>
          <ol className="my-6 space-y-3">
            {lesson.walkthrough.map((line, i) => (
              <li
                key={line}
                className="flex gap-3 text-sm leading-7 text-slate-400"
              >
                <span className="text-pink-300">0{i + 1}</span>
                {line}
              </li>
            ))}
          </ol>
          <p className="rounded-xl border-l-2 border-violet-300 bg-violet-400/10 p-4 text-sm leading-7 text-violet-100">
            {lesson.tip}
          </p>
          {lesson.sections.map((section) => (
            <section key={section.title} className="mt-8 border-t border-white/10 pt-7">
              <h3 className="mb-4 text-xl font-semibold">{section.title}</h3>
              {section.paragraphs.map((text) => <p key={text} className="mb-4 leading-8 text-slate-300">{text}</p>)}
              <CodeBlock code={section.code} />
              <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-emerald-300">Expected output</p>
              <pre className="overflow-auto rounded-xl bg-emerald-300/5 p-4 font-mono text-sm">{section.output}</pre>
              <p className="mt-4 text-sm leading-7 text-slate-400">{section.explanation}</p>
            </section>
          ))}
          <button
            className={`${primary} mt-6`}
            onClick={() => {
              update(lesson.id, true);
              setTab("quiz");
            }}
          >
            I have read this · Try the checkpoint
          </button>
        </article>
      )}
      {tab === "quiz" && (
        <div className="space-y-5">
          {!progress[lesson.id]?.read && (
            <p className="rounded-xl bg-amber-300/10 p-4 text-sm text-amber-100">
              Read the lesson and use its checkpoint button to mark it as
              explored. You can still practise the questions now.
            </p>
          )}
          {lesson.questions.map((_, i) => (
            <QuestionCard
              key={i}
              lesson={lesson}
              index={i}
              passed={!!progress[lesson.id]?.passed.includes(i)}
              onPass={(answer) => update(lesson.id, false, i, answer)}
            />
          ))}
          <div className={panel} aria-live="polite">
            <h2 className="text-xl font-semibold">
              {done ? "Mission complete. Well done!" : "Complete the mission"}
            </h2>
            <p className="my-3 text-sm leading-7 text-slate-400">
              {done
                ? `You earned 40 XP for this mission. Repeating it is great practice and never awards duplicate XP. ${index < lessons.length - 1 ? "The next mission is now unlocked." : "You completed the Python Foundations path!"}`
                : "Read the lesson and correctly answer both questions. You can retry as often as you need."}
            </p>
            {done && (
              <button
                className={primary}
                onClick={() => {
                  setTab("code");
                  window.scrollTo(0, 0);
                }}
              >
                Continue to coding
              </button>
            )}
          </div>
        </div>
      )}
      {tab === "visualize" && <TracePanel code={lesson.code} />}
      {tab === "code" && done && (
        <>
          <p className="mb-6 rounded-xl border border-pink-300/20 bg-pink-300/5 p-4 text-sm leading-7 text-slate-300">
            Reading and checkpoint complete. Now practise this chapter with two coding questions.
            Your code saves separately for each exercise. Use hints, error explanations or the reference solution when you need help.
          </p>
          <Suspense fallback={<p role="status">Opening your chapter exercises…</p>}>
            <CodeWorkspace chapterId={lesson.id} />
          </Suspense>
          <div className={`${panel} mt-8`}>
            <h2 className="text-xl font-semibold">Ready for the next step?</h2>
            <p className="my-3 text-sm leading-7 text-slate-400">
              Practise both exercises at your own pace. Your reading and quiz XP is saved. Signed-in learners can earn coding XP once per exercise after all three checks pass.
            </p>
            <div className="flex flex-wrap gap-3">
              <button className={primary} onClick={() => index < lessons.length - 1 ? open(lessons[index + 1].id) : back()}>
                {index < lessons.length - 1 ? "Next mission" : "Back to learning path"}
              </button>
              <button className="rounded-xl border border-white/15 px-5 py-3 text-sm text-slate-300" onClick={() => setTab("quiz")}>Review checkpoint</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-2xl border border-white/10 bg-[#120d20] p-5 font-mono text-sm leading-7 text-pink-100">
      <code>{code}</code>
    </pre>
  );
}
function QuestionCard({
  lesson,
  index,
  passed,
  onPass,
}: {
  lesson: Lesson;
  index: number;
  passed: boolean;
  onPass: (answer: number) => void;
}) {
  const question = lesson.questions[index];
  const [selected, setSelected] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState<number | null>(null);
  const [hint, setHint] = useState(false);
  const correct = submitted === question.correct;
  return (
    <article className={panel}>
      <p className="mb-3 text-xs uppercase tracking-widest text-violet-300">
        Question {index + 1} of {lesson.questions.length}
        {passed ? " · Passed" : ""}
      </p>
      <h2 className="mb-5 text-lg font-semibold">{question.prompt}</h2>
      {question.code && <CodeBlock code={question.code} />}
      <fieldset className="my-5 space-y-3">
        <legend className="sr-only">Choose one answer</legend>
        {question.options.map((option, i) => (
          <label
            key={option}
            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-sm ${selected === i ? "border-pink-300/50 bg-pink-300/10" : "border-white/10 hover:bg-white/5"}`}
          >
            <input
              type="radio"
              name={`${lesson.id}-${index}`}
              checked={selected === i}
              onChange={() => {
                setSelected(i);
                setSubmitted(null);
              }}
              className="accent-pink-300"
            />
            <span className="whitespace-pre-wrap font-mono">{option}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setHint(!hint)}
          className="text-sm text-violet-300"
        >
          {hint ? "Hide hint" : "Need a hint?"}
        </button>
        <button
          disabled={selected === null}
          className={primary}
          onClick={() => {
            setSubmitted(selected);
            if (selected === question.correct) onPass(selected);
          }}
        >
          Check answer
        </button>
      </div>
      {hint && (
        <p className="mt-4 rounded-xl bg-violet-400/10 p-4 text-sm leading-7 text-violet-100">
          Hint: {question.hint}
        </p>
      )}
      {submitted !== null && (
        <div
          role="status"
          className={`mt-4 rounded-xl p-4 text-sm leading-7 ${correct ? "bg-emerald-300/10 text-emerald-100" : "bg-amber-300/10 text-amber-100"}`}
        >
          <strong>{correct ? "Correct! " : "Not quite. Try again. "}</strong>
          {correct ? question.explanation : question.hint}
        </div>
      )}
    </article>
  );
}

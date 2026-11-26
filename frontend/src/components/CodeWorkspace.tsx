import { useEffect, useState } from "react";
import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api.js";
import "monaco-editor/languages/definitions/python/register.js";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import { Play, Terminal } from "lucide-react";
import TutorPanel from "./TutorPanel";
import TracePanel from "./TracePanel";
import SolutionPanel from "./SolutionPanel";
import { useDrafts } from "../lib/useDrafts";
import { lessons } from "../data/lessons";
import { useAuth } from "./AuthProvider";
import { useLearningStats } from "./LearningStats";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
monaco.editor.defineTheme("codequest-sunset", {
  base: "vs-dark", inherit: true,
  rules: [
    { token: "comment", foreground: "A89AB6", fontStyle: "italic" },
    { token: "keyword", foreground: "F9A8D4" },
    { token: "string", foreground: "FDC99B" },
    { token: "number", foreground: "C4B5FD" },
  ],
  colors: {
    "editor.background": "#160F22", "editor.foreground": "#F3EAF9",
    "editorLineNumber.foreground": "#9B8CAE", "editorLineNumber.activeForeground": "#F9A8D4",
    "editor.lineHighlightBackground": "#241831", "editor.selectionBackground": "#F472B633",
    "editorCursor.foreground": "#F9A8D4", "editor.inactiveSelectionBackground": "#C4B5FD22",
  },
});
interface Challenge {
  id: string;
  title: string;
  task: string;
  starter: string;
  expected: string;
  hints: string[];
  chapter_id: string;
}
interface CheckResult {
  status: string; passed: boolean; message: string;
  reward?: {awarded:number; mode:string|null; message:string}|null;
  cases: { inputs?: Record<string, unknown>; call?: { name: string; args: unknown[] }; expected: string; stdout: string; error: string; passed: boolean }[];
}
interface Result {
  status: "ok" | "error" | "timeout" | "output_limit";
  stdout: string;
  stderr: string;
  passed: boolean;
}
const button =
  "rounded-xl bg-pink-300 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-pink-200 disabled:cursor-not-allowed disabled:opacity-40";

function errorGuide(result: Result) {
  if (result.status === "timeout")
    return "The run reached its time limit. Check that every loop can finish. If this short example normally works, wait for Docker to be ready and retry.";
  if (result.status === "output_limit")
    return "Your program printed too much. Try printing only the final result outside a loop.";
  if (/NameError/.test(result.stderr))
    return "Python could not find a name. Check its spelling, capitalization, and whether you assigned it a value before using it.";
  if (/IndentationError|TabError/.test(result.stderr))
    return "Python groups code using indentation. Use four spaces consistently inside if statements, loops, and functions.";
  if (/SyntaxError/.test(result.stderr))
    return "Python could not read this instruction. Check the indicated line for missing colons, quotation marks, or closing brackets.";
  if (/TypeError/.test(result.stderr))
    return "An operation received the wrong type of value. Check whether you are mixing text and numbers or passing the wrong arguments.";
  if (/IndexError/.test(result.stderr))
    return "That list position does not exist. The first index is 0; the last is the list length minus 1.";
  if (/ZeroDivisionError/.test(result.stderr))
    return "A division used zero as the divisor. Check the value before dividing.";
  if (result.status === "error")
    return "The program stopped before finishing. Read the last line of the Python error below and check the referenced line.";
  return result.passed
    ? "Your output matches the example. Review how each line contributes to the result."
    : "The program ran, but its output differs from the target. Compare spelling, capitalization, and calculations.";
}

export default function CodeWorkspace({ chapterId, weekly = false }: { chapterId?: string; weekly?: boolean }) {
  const {user} = useAuth();
  const {headers:identityHeaders,refresh:refreshStats} = useLearningStats();
  const Heading = chapterId ? "h2" : "h1";
  const drafts = useDrafts();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [selected, setSelected] = useState("");
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [checked, setChecked] = useState<CheckResult | null>(null);
  const [tutorExecution, setTutorExecution] = useState<Omit<
    Result,
    "passed"
  > | null>(null);
  useEffect(() => {
    setTutorExecution(null);
    setChecked(null);
  }, [code, selected]);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [tracing, setTracing] = useState(false);
  const executing = running || tracing;
  const [hint, setHint] = useState(0);
  const [hintLoading,setHintLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const challenge = challenges.find((item) => item.id === selected);
  const questionIndex = challenges.findIndex((item) => item.id === selected);
  function chooseQuestion(id: string) {
    const next = challenges.find((item) => item.id === id);
    if (executing || !next) return;
    setSelected(next.id);
    setCode(drafts.get(next.id, next.starter));
    setResult(null);
    setChecked(null);
    setTutorExecution(null);
    setNotice("");
    setHint(0);
  }
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotice("");
    fetch(weekly?"/api/practice/weekly":"/api/practice/challenges", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            "Start the FastAPI backend on port 8000, then retry.",
          );
        const payload = await response.json();
        const data: Challenge[] = weekly ? [payload.challenge] : payload;
        const available = chapterId
          ? data.filter(item => (item.chapter_id || item.id) === chapterId)
          : data;
        if (!available.length) throw new Error("No exercises are available for this chapter. Retry loading.");
        setChallenges(available);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setNotice(error.message || "Cannot load challenges.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry, chapterId, weekly]);
  useEffect(() => {
    if (drafts.ready && challenges.length && !selected) {
      setSelected(challenges[0].id);
      setCode(drafts.get(challenges[0].id, challenges[0].starter));
    }
  }, [drafts.ready, challenges, selected]);
  function edit(value: string) {
    setCode(value);
    drafts.save(selected, value);
    setResult(null);
    setChecked(null);
    setNotice("");
  }
  async function showHint() {
    if(!challenge || hintLoading)return;
    const id=selected;
    setHintLoading(true);
    try{
      if(user){
        const response=await fetch("/api/practice/challenges/"+encodeURIComponent(id)+"/help",{
          method:"POST",headers:identityHeaders,signal:AbortSignal.timeout(10000),
        });
        const data=await response.json();
        if(!response.ok)throw new Error(typeof data.detail==="string"?data.detail:"Could not record help usage. Retry.");
        refreshStats();
      }
      setHint(value=>value+1);
    }catch(error){setNotice(error instanceof Error?error.message:"Could not open the hint. Retry.");}
    finally{setHintLoading(false);}
  }
  async function run(check = false) {
    if (executing) return;
    setRunning(true);
    setResult(null);
    setChecked(null);
    setTutorExecution(null);
    setNotice("");
    try {
      const response = await fetch(check ? "/api/practice/check" : "/api/practice/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...identityHeaders },
        body: JSON.stringify({ challenge_id: selected, code }),
        signal: AbortSignal.timeout(35000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Submission rejected. Check the code length and retry.",
        );
      if (check) {
        setChecked(data);
        if(data.reward)refreshStats();
        const failed = (data as CheckResult).cases.find(test => test.error && !test.error.includes("Keep a top-level starting assignment") && !test.error.startsWith("TraceLimit:"));
        if (failed) setTutorExecution({
          status: "error", stdout: failed.stdout,
          stderr: "During Check code with test input " + JSON.stringify(failed.call || failed.inputs) + ":\n" + failed.error,
        });
      }
      else { setResult(data); setTutorExecution(data); }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Execution is unavailable. Please retry.",
      );
    } finally {
      setRunning(false);
    }
  }
  return (
    <>
      <p className="text-xs font-bold uppercase tracking-[.2em] text-pink-300">
        {weekly ? "Weekly quest · Python" : chapterId ? "3 · Chapter practice · Python" : "Practice lab · Python"}
      </p>
      <Heading className="mb-3 mt-3 text-3xl font-bold sm:text-4xl">
        {weekly ? "A fresh quest for this week." : chapterId ? "Put this chapter into practice." : "Turn understanding into code."}
      </Heading>
      <p className="mb-7 max-w-2xl leading-7 text-slate-400">
        Try a small challenge, compare your output, and learn from each attempt.
        Use written hints or ask the AI tutor for help with your current code.
      </p>
      <p className="mb-6 rounded-xl border border-violet-300/20 bg-violet-300/5 p-4 text-sm leading-7 text-slate-300">
        {user ? "First successful Check code: 30 XP without CodeQuest hints, 25 XP with hints, or 5 learning XP after viewing the reference. Each exercise rewards once. Help use stays recorded for this exercise; fresh questions offer a new independent attempt." : "Guest practice is available. Sign in to earn coding XP and track daily goals. Guest lesson progress stays separate from account rewards."}
      </p>
      {drafts.error ? (
        <div role="alert" className="rounded-xl bg-amber-300/10 p-5">
          <p className="mb-3">{drafts.error}</p>
          <div className="flex flex-wrap gap-3">
            <button className={button} onClick={drafts.retry}>Retry drafts</button>
            {drafts.continueTemporarily && <button className="rounded-xl border border-white/20 px-4 py-2.5 text-sm" onClick={drafts.continueTemporarily}>Continue without saved drafts</button>}
          </div>
        </div>
      ) : loading || !drafts.ready ? (
        <p role="status">Loading challenges…</p>
      ) : !challenge ? (
        <div
          role="alert"
          className="rounded-2xl bg-amber-300/10 p-5 text-amber-100"
        >
          {notice}
          <button
            onClick={() => setRetry(retry + 1)}
            className={`${button} ml-3`}
          >
            Retry connection
          </button>
        </div>
      ) : (
        <>
          <label className="mb-3 block text-sm text-slate-300">
            Choose a challenge
            <select
              aria-label="Choose a challenge"
              disabled={executing || hintLoading}
              value={selected}
              onChange={(event) => chooseQuestion(event.target.value)}
              className="mt-2 block w-full rounded-xl border border-white/15 bg-[#21162e] p-3"
            >
              {lessons.map((lesson, index) => <optgroup key={lesson.id} label={`${index + 1}. ${lesson.title}`}>
                {challenges.filter(item => (item.chapter_id || item.id) === lesson.id).map(item => <option key={item.id} value={item.id}>{challenges.indexOf(item) + 1}. {item.title}</option>)}
              </optgroup>)}
            </select>
          </label>
          <nav aria-label="Question navigation" className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              aria-label="Previous question"
              disabled={executing || hintLoading || questionIndex <= 0}
              onClick={() => chooseQuestion(challenges[questionIndex - 1]?.id)}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <p aria-live="polite" aria-atomic="true" className="text-sm font-semibold text-pink-300">
              Question {questionIndex + 1} of {challenges.length}
            </p>
            <button
              aria-label="Next question"
              disabled={executing || hintLoading || questionIndex >= challenges.length - 1}
              onClick={() => chooseQuestion(challenges[questionIndex + 1]?.id)}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </nav>
          <div className="grid gap-5 xl:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-[#21162e] p-5">
                <h2 className="mb-3 text-lg font-semibold">
                  {challenge.title}
                </h2>
                <p className="text-sm leading-7 text-slate-300">
                  {challenge.task}
                </p>
                <p className="mb-2 mt-5 text-xs uppercase tracking-widest text-pink-300">
                  Target output
                </p>
                <pre className="font-mono text-lg">{challenge.expected}</pre>
                <p className="mt-4 text-xs leading-6 text-slate-400">
                  Run code checks the example output. Check code tries three
                  public cases. Keep the starting variable names; the checker
                  replaces their first top-level assignment with each test input.
                  Function exercises also check returned values.
                </p>
              </div>
              <div className="rounded-2xl border border-violet-400/20 bg-violet-400/10 p-5">
                <h2 className="font-semibold">Challenge hints</h2>
                {challenge.hints.slice(0, hint).map((text, i) => (
                  <p
                    key={text}
                    className="mt-4 text-sm leading-7 text-violet-100"
                  >
                    {i + 1}. {text}
                  </p>
                ))}
                <button
                  disabled={hintLoading || hint >= challenge.hints.length}
                  onClick={() => void showHint()}
                  className="mt-4 text-sm font-semibold text-violet-300 disabled:opacity-40"
                >
                  {hintLoading ? "Opening hint…" : hint === 0
                    ? "Show a hint"
                    : hint === challenge.hints.length
                      ? "All hints shown"
                      : "Show next hint"}
                </button>
              </div>
            </aside>
            <div className="min-w-0 space-y-5">
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#21162e]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                  <span className="font-mono text-sm text-slate-300">
                    main.py
                  </span>
                  <div className="flex flex-wrap gap-3">
                    <button
                      disabled={executing}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Replace your current code with the starter?",
                          )
                        ) {
                          edit(challenge.starter);
                          setResult(null);
                          setNotice("");
                        }
                      }}
                      className="text-sm text-slate-400 disabled:opacity-40"
                    >
                      Reset
                    </button>
                    <button
                      disabled={executing || !code.trim() || code.length > 12000}
                      onClick={() => run()}
                      className={button}
                    >
                      <Play className="mr-1 inline" size={14} />
                      {running ? "Running…" : "Run code"}
                    </button>
                    <button disabled={executing || !code.trim() || code.length > 12000} onClick={() => run(true)} className={button}>Check code</button>
                  </div>
                </div>
                <Editor
                  height="360px"
                  language="python"
                  theme="codequest-sunset"
                  value={code}
                  onChange={(value) => {
                    edit(value || "");
                    setResult(null);
                    setNotice("");
                  }}
                  loading={
                    <p className="p-5 text-sm text-slate-400">
                      Loading Python editor…
                    </p>
                  }
                  options={{
                    editContext: false,
                    readOnly: executing,
                    minimap: { enabled: false },
                    fontSize: 14,
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 4,
                    insertSpaces: true,
                    ariaLabel: "Python code editor",
                  }}
                />
                <p className="border-t border-white/10 p-3 text-xs text-slate-400">
                  {code.length}/12,000 characters · {drafts.status} · input() is not supported yet
                  {drafts.status.includes("could not save") && <button onClick={drafts.retry} className="ml-2 text-pink-300">Retry saving</button>}
                </p>
              </div>
              <section
                aria-live="polite"
                className="rounded-2xl border border-white/10 bg-[#21162e] p-5"
              >
                <h2 className="mb-4 flex items-center gap-2 font-semibold">
                  <Terminal size={18} className="text-pink-300" />
                  Output & feedback
                </h2>
                {notice && (
                  <p
                    role="alert"
                    className="rounded-xl bg-amber-300/10 p-4 text-sm leading-7 text-amber-100"
                  >
                    {notice}
                  </p>
                )}
                {running && <p>Running your code in the execution worker…</p>}
                {!running && !notice && !result && (
                  <p className="text-sm text-slate-400">
                    Run your code to see output here.
                  </p>
                )}
                {result && (
                  <>
                    <p
                      className={`mb-3 font-semibold ${result.passed ? "text-emerald-300" : "text-amber-200"}`}
                    >
                      {result.passed
                        ? "Output matched"
                        : result.status === "ok"
                          ? "Output differs"
                          : result.status === "timeout"
                            ? "Time limit reached"
                            : result.status === "output_limit"
                              ? "Output limit reached"
                              : "Python needs your attention"}
                    </p>
                    <p className="mb-4 text-sm leading-7 text-slate-300">
                      {errorGuide(result)}
                    </p>
                    <p className="mb-2 text-xs uppercase tracking-widest text-slate-400">
                      Standard output
                    </p>
                    <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#120d20] p-4 font-mono text-sm">
                      {result.stdout || "(no output)"}
                    </pre>
                    {result.stderr && (
                      <>
                        <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-rose-300">
                          Python error details
                        </p>
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-rose-400/5 p-4 font-mono text-xs leading-6 text-rose-200">
                          {result.stderr}
                        </pre>
                      </>
                    )}
                  </>
                )}
              </section>
              {checked && <section aria-live="polite" className="rounded-2xl border border-pink-300/20 bg-[#21162e] p-5">
                <h2 className="text-lg font-semibold">{checked.passed ? "All 3 checks passed" : "Review your test results"}</h2>
                <p className="my-3 text-sm leading-7 text-slate-400">{checked.message}</p>
                {checked.reward && <p role="status" className="my-3 rounded-xl bg-violet-300/10 p-4 text-sm text-violet-100">{checked.reward.message}{checked.reward.awarded>0?" ("+checked.reward.mode+" solve)":""}</p>}
                {checked.cases.map((test, index) => <div key={index} className="mt-4 rounded-xl border border-white/10 p-4">
                  <h3 className={test.passed ? "text-emerald-300" : "text-amber-200"}>Case {index + 1} · {test.passed ? "Passed" : "Try again"}</h3>
                  <p className="my-2 break-words font-mono text-xs text-slate-300">Input: {JSON.stringify(test.call || test.inputs)}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><p className="text-xs text-slate-400">Expected</p><pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm">{test.expected || "(no output)"}</pre></div>
                    <div><p className="text-xs text-slate-400">Your output</p><pre className="mt-2 whitespace-pre-wrap break-words font-mono text-sm">{test.stdout || "(no output)"}</pre></div>
                  </div>
                  {test.error && <p className="mt-3 break-words text-sm text-rose-300">{test.error}</p>}
                </div>)}
              </section>}
              <TutorPanel
                challengeId={selected}
                code={code}
                execution={tutorExecution}
              />
              <SolutionPanel
                key={selected}
                challengeId={selected}
                code={code}
                running={executing}
                onUseCode={(value) => {
                  edit(value);
                  setResult(null);
                  setNotice("");
                }}
              />
              <TracePanel code={code} onExecution={setTutorExecution} disabled={running} onBusyChange={setTracing} />
            </div>
          </div>
        </>
      )}
    </>
  );
}

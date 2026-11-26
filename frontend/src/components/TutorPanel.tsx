import { useEffect, useId, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { useLearningStats } from "./LearningStats";

interface Execution {
  status: "ok" | "error" | "timeout" | "output_limit";
  stdout: string;
  stderr: string;
}
interface Advice {
  source?: "ai" | "authored_fallback";
  concept: string;
  hint: string;
  next_step: string;
  line: number | null;
  level: number;
}
export default function TutorPanel({
  challengeId,
  code,
  execution,
}: {
  challengeId: string;
  code: string;
  execution: Execution | null;
}) {
  const {headers:identityHeaders,refresh:refreshStats} = useLearningStats();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [answer, setAnswer] = useState<Advice | null>(null);
  const [level, setLevel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const sequence = useRef(0);
  const active = useRef<AbortController | null>(null);
  const errorHelpId = useId();

  useEffect(() => {
    const controller = new AbortController();
    setConfigured(null);
    setStatusMessage("Checking tutor availability…");
    fetch("/api/tutor/status", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        setConfigured(data.configured);
        setStatusMessage(
          data.configured
            ? "AI is configured. Ask for a hint when you need one."
            : "AI setup is pending. Add the private Groq key on the backend, then refresh availability.",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setConfigured(false);
          setStatusMessage(
            "Cannot reach the tutor service. Written challenge hints still work.",
          );
        }
      });
    return () => controller.abort();
  }, [refresh]);
  useEffect(() => {
    sequence.current++;
    active.current?.abort();
    setBusy(false);
    setAnswer(null);
    setLevel(0);
    setError("");
    return () => {
      sequence.current++;
      active.current?.abort();
    };
  }, [code, execution, challengeId]);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  const seconds = Math.max(0, Math.ceil((retryAt - clock) / 1000));

  async function ask(mode: "hint" | "explain_error") {
    const request = ++sequence.current;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 25000);
    const nextLevel =
      mode === "hint" ? Math.min(level + 1, 3) : Math.max(level, 1);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/tutor/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...identityHeaders },
        body: JSON.stringify({
          challenge_id: challengeId,
          code,
          level: nextLevel,
          mode,
          execution: execution
            ? {
                status: execution.status,
                stdout: execution.stdout,
                stderr: execution.stderr,
              }
            : null,
        }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (request !== sequence.current) return;
      if (response.status === 429) {
        const delay = Number(response.headers.get("Retry-After") || 60);
        setRetryAt(Date.now() + Math.min(3600, Math.max(1, delay)) * 1000);
        setClock(Date.now());
      }
      if (!response.ok)
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "The tutor could not help with this request. Try a written hint.",
        );
      setAnswer(data);
      refreshStats();
      setLevel(nextLevel);
    } catch (error) {
      if (request === sequence.current)
        setError(
          controller.signal.aborted
            ? "The tutor took too long. Please retry or use a written hint."
            : error instanceof Error
              ? error.message
              : "Cannot reach the AI tutor.",
        );
    } finally {
      window.clearTimeout(timeout);
      if (request === sequence.current) setBusy(false);
    }
  }
  const disabled =
    !configured || busy || !code.trim() || code.length > 12000 || seconds > 0;
  const errorHelp = busy
    ? "Wait for the current tutor response to finish."
    : !execution
      ? "Run code or use Visualize this code first. Explain my error becomes available when Python reports an error."
      : execution.status === "ok"
        ? "The latest execution has no Python error. For unexpected output, use Ask AI for a hint instead."
        : "An error was found in the latest execution. Use Explain my error for help understanding it.";
  return (
    <section
      aria-label="AI tutor"
      className="rounded-2xl border border-violet-300/25 bg-gradient-to-br from-violet-400/10 to-pink-300/5 p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Sparkles size={19} className="text-violet-300" />
          CodeQuest AI tutor
        </h2>
        <span className="rounded-full border border-violet-300/20 px-2 py-1 text-[10px] text-violet-200">
          Powered by Groq
        </span>
      </div>
      <p className="mb-3 text-xs leading-6 text-slate-400">{statusMessage}</p>
      {!configured && configured !== null && (
        <button
          onClick={() => setRefresh(refresh + 1)}
          className="mb-3 text-sm text-pink-300"
        >
          Refresh availability
        </button>
      )}
      <p className="mb-4 text-sm leading-7 text-slate-300">
        Start with a clue, then ask for more detail. Only when you ask, your
        current code, challenge and latest run output/error are sent to Groq.
        Avoid including personal information or secrets.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          disabled={disabled || level >= 3}
          onClick={() => void ask("hint")}
          className="rounded-xl bg-violet-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy
            ? "Thinking…"
            : level === 0
              ? "Ask AI for a hint"
              : level === 1
                ? "Get a more specific hint"
                : level === 2
                  ? "Explain the approach"
                  : "All three hint levels explored"}
        </button>
        <button
          disabled={disabled || !execution || execution.status === "ok"}
          aria-describedby={errorHelpId}
          title={errorHelp}
          onClick={() => void ask("explain_error")}
          className="rounded-xl border border-violet-300/30 px-4 py-2.5 text-sm text-violet-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Explain my error
        </button>
      </div>
      <p
        id={errorHelpId}
        className="mt-3 text-xs leading-6 text-slate-400"
        aria-live="polite"
      >
        {errorHelp}
      </p>
      <div aria-live="polite">
        {seconds > 0 && (
          <p className="mt-4 text-xs text-amber-200">
            You can ask again in {seconds} seconds.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-amber-300/10 p-4 text-sm leading-7 text-amber-100"
          >
            {error}
          </p>
        )}
        {answer && (
          <article className="mt-5 rounded-xl border border-violet-300/15 bg-[#120d20]/70 p-5">
            <p className="mb-2 text-xs uppercase tracking-widest text-violet-300">
              {answer.source === "authored_fallback" ? "Written clue" : "AI hint"} · Level {answer.level}
              {answer.line ? ` · Look at line ${answer.line}` : ""}
            </p>
            <h3 className="mb-3 break-words font-semibold">{answer.concept}</h3>
            {answer.source === "authored_fallback" && <p className="mb-3 text-xs leading-6 text-slate-400">Here is a written clue to help you reason through the problem before seeing a concrete edit.</p>}
            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">
              {answer.hint}
            </p>
            <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-pink-100">
              <strong>Your next step: </strong>
              {answer.next_step}
            </p>
          </article>
        )}
      </div>
      <p className="mt-4 text-xs leading-6 text-slate-400">
        AI suggestions can be mistaken. Run your code to check changes. Editing
        code or running it again starts a fresh hint sequence.
      </p>
    </section>
  );
}

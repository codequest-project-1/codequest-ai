import { useEffect, useRef, useState } from "react";
import { BookOpen, Code2 } from "lucide-react";
import { useLearningStats } from "./LearningStats";
interface Solution {
  challenge_id: string;
  title: string;
  code: string;
  summary: string;
  expected_output: string;
  steps: { line: number; text: string }[];
}
export default function SolutionPanel({
  challengeId,
  code,
  onUseCode,
  running,
}: {
  challengeId: string;
  code: string;
  onUseCode: (code: string) => void;
  running: boolean;
}) {
  const {headers:identityHeaders,refresh:refreshStats} = useLearningStats();
  const [solution, setSolution] = useState<Solution | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  async function reveal() {
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/practice/challenges/${encodeURIComponent(challengeId)}/solution`,
        { signal: controller.signal, headers: identityHeaders },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "The reference solution could not be loaded.",
        );
      if (!controller.signal.aborted) {setSolution(data);refreshStats();}
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error
            ? error.message
            : "Cannot load the reference solution.",
        );
      else setError("Loading took too long. Please try again.");
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Reference solution"
      className="rounded-2xl border border-amber-300/20 bg-amber-300/[.035] p-5"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <BookOpen size={19} className="text-amber-300" />
        Still stuck? Learn from a solution.
      </h2>
      <p className="my-3 text-sm leading-7 text-slate-400">
        Try the hints first if you can. This reveals a complete reference answer
        for the selected challenge. Viewing it does not complete a lesson or
        earn XP. For signed-in learners, viewing a reference sets this exercise's first-solve reward to 5 learning XP after all checks pass.
      </p>
      {!solution && (
        <button
          disabled={busy}
          onClick={() => void reveal()}
          className="rounded-xl border border-amber-300/30 px-4 py-2.5 text-sm font-semibold text-amber-100 disabled:opacity-40"
        >
          {busy ? "Loading solution…" : "Show correct code"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-amber-200">
          {error}
        </p>
      )}
      {solution && (
        <>
          <p className="mb-3 text-xs uppercase tracking-widest text-amber-200">
            Reference solution · Written example
          </p>
          <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#120d20] p-4 font-mono text-sm leading-7 text-pink-100">
            <code>{solution.code}</code>
          </pre>
          <p className="mt-3 text-sm text-slate-400">
            Expected output:{" "}
            <span className="font-mono text-emerald-200">
              {solution.expected_output}
            </span>
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              aria-expanded={showExplanation}
              onClick={() => setShowExplanation(!showExplanation)}
              className="rounded-xl bg-amber-200 px-4 py-2.5 text-sm font-semibold text-slate-950"
            >
              {showExplanation ? "Hide explanation" : "Explain this code"}
            </button>
            <button
              disabled={running}
              onClick={() => {
                if (attempt === null) setAttempt(code);
                onUseCode(solution.code);
              }}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-slate-200 disabled:opacity-40"
            >
              <Code2 size={15} className="mr-1 inline" />
              Use solution in editor
            </button>
            {attempt !== null && (
              <button
                disabled={running}
                onClick={() => {
                  onUseCode(attempt);
                  setAttempt(null);
                }}
                className="rounded-xl border border-pink-300/20 px-4 py-2.5 text-sm text-pink-200 disabled:opacity-40"
              >
                Restore my attempt
              </button>
            )}
          </div>
          <p className="mt-3 text-xs leading-6 text-slate-400">
            The reference is not AI-generated. Loading it never runs code
            automatically. Your attempt can be restored while this challenge
            stays open.
          </p>
          {showExplanation && (
            <div className="mt-5 rounded-xl border border-amber-300/15 bg-[#120d20]/50 p-5">
              <h3 className="mb-3 font-semibold">How this solution works</h3>
              <p className="mb-4 text-sm leading-7 text-slate-300">
                {solution.summary}
              </p>
              <ol className="space-y-4">
                {solution.steps.map((step) => (
                  <li
                    key={step.line}
                    className="flex gap-3 text-sm leading-7 text-slate-300"
                  >
                    <span className="shrink-0 font-mono text-xs text-amber-200">
                      Line {step.line}
                    </span>
                    <span>{step.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  );
}

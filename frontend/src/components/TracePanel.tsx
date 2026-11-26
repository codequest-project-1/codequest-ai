import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
interface Frame {
  line: number;
  variables: Record<string, string>;
  changed: string[];
  stdout: string;
  explanation: string;
}
interface Trace {
  status: "ok" | "error" | "unsupported" | "limit";
  frames: Frame[];
  message: string;
  stdout: string;
  error: string;
}
export default function TracePanel({
  code,
  onExecution,
  disabled = false,
  onBusyChange,
}: {
  code: string;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onExecution?: (
    context: { status: "ok" | "error"; stdout: string; stderr: string } | null,
  ) => void;
}) {
  const [trace, setTrace] = useState<Trace | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  useEffect(() => {
    sequence.current++;
    controller.current?.abort();
    setTrace(null);
    setStep(0);
    setBusy(false);
    onBusyChange?.(false);
    setPlaying(false);
    setError("");
    onExecution?.(null);
    return () => {
      sequence.current++;
      controller.current?.abort();
      onBusyChange?.(false);
    };
  }, [code, onExecution, onBusyChange]);
  useEffect(() => {
    if (!playing || !trace) return;
    if (step >= trace.frames.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep(step + 1), 900);
    return () => clearTimeout(timer);
  }, [playing, trace, step]);
  async function generate() {
    if (busy || disabled) return;
    const id = ++sequence.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const timeout = window.setTimeout(() => abort.abort(), 35000);
    setBusy(true);
    onBusyChange?.(true);
    setPlaying(false);
    setError("");
    setTrace(null);
    onExecution?.(null);
    try {
      const response = await fetch("/api/practice/trace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        signal: abort.signal,
      });
      const data = await response.json();
      if (id !== sequence.current) return;
      if (!response.ok)
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "The trace could not be created. Check the runner and try again.",
        );
      setTrace(data);
      setStep(0);
      if (data.status === "ok" || data.status === "error") {
        onExecution?.({
          status: data.status,
          stdout: data.stdout,
          stderr: data.error || "",
        });
      }
    } catch (error) {
      if (id === sequence.current)
        setError(
          abort.signal.aborted
            ? "Visualization took too long. Try a smaller example."
            : error instanceof Error
              ? error.message
              : "Visualization is unavailable.",
        );
    } finally {
      window.clearTimeout(timeout);
      if (id === sequence.current) {
        setBusy(false);
        onBusyChange?.(false);
      }
    }
  }
  const frame = trace?.frames[step];
  const control =
    "rounded-xl border border-white/15 px-3 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30";
  return (
    <section
      aria-label="Execution visualizer"
      className="min-w-0 rounded-2xl border border-pink-300/20 bg-[#21162e] p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-pink-300">
            See what happens
          </p>
          <h2 className="mt-2 text-xl font-semibold">Code in motion</h2>
        </div>
        <button
          disabled={disabled || busy || !code.trim() || code.length > 12000}
          onClick={() => void generate()}
          className="rounded-xl bg-pink-300 px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:opacity-40"
        >
          {busy
            ? "Building trace…"
            : trace
              ? "Generate new trace"
              : "Visualize this code"}
        </button>
      </div>
      <p className="mb-5 text-sm leading-7 text-slate-400">
        Supports assignments, arithmetic, if/else, range and while loops, and print.
        Functions, lists, imports, break/continue and loop else blocks are not supported yet. Each
        snapshot shows state after the highlighted line executes.
      </p>
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-amber-300/10 p-4 text-sm leading-7 text-amber-100"
        >
          {error}
        </p>
      )}
      {trace && trace.status !== "ok" && (
        <div
          role="status"
          className="mb-5 rounded-xl bg-amber-300/10 p-4 text-sm leading-7 text-amber-100"
        >
          <strong>
            {trace.status === "unsupported"
              ? "This feature is not visualized yet. "
              : trace.status === "limit"
                ? "Trace limit reached. "
                : "Python stopped. "}
          </strong>
          {trace.message}
          {trace.error && trace.error !== trace.message && (
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">
              {trace.error}
            </pre>
          )}
        </div>
      )}
      {trace?.status === "ok" && !frame && (
        <p className="text-sm text-slate-400">
          The program finished without any executable statements to step
          through.
        </p>
      )}
      {frame && (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <div
              className="max-h-80 overflow-auto rounded-xl bg-[#120d20] p-3 font-mono text-xs leading-8"
              aria-label="Traced source"
            >
              {code.split("\n").map((line, i) => (
                <div
                  key={i}
                  aria-current={frame.line === i + 1 ? "step" : undefined}
                  className={`whitespace-pre rounded px-2 ${frame.line === i + 1 ? "border-l-2 border-pink-300 bg-pink-300/15 text-pink-100" : "text-slate-400"}`}
                >
                  <span className="mr-3 text-slate-400">{i + 1}</span>
                  {line || " "}
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-white/10 bg-pink-300/[.025] p-4">
              <h3 className="mb-3 text-xs uppercase tracking-widest text-pink-300">
                Variable memory
              </h3>
              {Object.keys(frame.variables).length === 0 ? (
                <p className="text-sm text-slate-400">
                  No variables stored yet.
                </p>
              ) : (
                <dl className="grid gap-2">
                  {Object.entries(frame.variables).map(([name, value]) => (
                    <div
                      key={name}
                      className={`rounded-lg border px-3 py-2 ${frame.changed.includes(name) ? "border-pink-300/40 bg-pink-300/10" : "border-white/10"}`}
                    >
                      <dt className="flex items-center justify-between gap-2 font-mono text-xs text-slate-300">
                        {name}
                        {frame.changed.includes(name) && (
                          <span className="font-sans text-[10px] text-pink-300">
                            changed
                          </span>
                        )}
                      </dt>
                      <dd className="mt-1 break-words font-mono text-base text-white">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
          <div aria-live="polite">
            <p className="my-4 rounded-xl bg-violet-400/10 p-4 text-sm leading-7 text-violet-100">
              {frame.explanation}
            </p>
            <h3 className="mb-2 text-xs uppercase tracking-widest text-slate-400">
              Output so far
            </h3>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-[#120d20] p-4 font-mono text-sm text-emerald-200">
              {frame.stdout || "(no output yet)"}
            </pre>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              Step {step + 1} of {trace!.frames.length} · Line {frame.line}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                aria-label="Restart trace"
                className={control}
                onClick={() => {
                  setStep(0);
                  setPlaying(false);
                }}
              >
                <RotateCcw size={15} />
              </button>
              <button
                className={control}
                disabled={step === 0}
                onClick={() => {
                  setStep(step - 1);
                  setPlaying(false);
                }}
              >
                <ChevronLeft className="inline" size={14} />
                Previous
              </button>
              <button
                className={control}
                onClick={() => {
                  if (step === trace!.frames.length - 1) setStep(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? (
                  <>
                    <Pause className="mr-1 inline" size={14} />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="mr-1 inline" size={14} />
                    Play trace
                  </>
                )}
              </button>
              <button
                className={control}
                disabled={step === trace!.frames.length - 1}
                onClick={() => {
                  setStep(step + 1);
                  setPlaying(false);
                }}
              >
                Next step
                <ChevronRight className="inline" size={14} />
              </button>
            </div>
          </div>
        </>
      )}
      {!trace && !busy && !error && (
        <p className="text-sm text-slate-400">
          Generate a trace, then step through changes at your own pace.
        </p>
      )}
    </section>
  );
}

import { createContext, useContext, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Code2, ShieldCheck, Sparkles } from "lucide-react";

export interface User {
  id: string;
  name: string;
  email: string;
  needs_display_name?: boolean;
}
interface AuthState {
  user: User | null;
  openAuth: () => void;
  signout: () => Promise<void>;
}
const Context = createContext<AuthState>(null!);
export function useAuth() {
  return useContext(Context);
}

export async function accountRequest(path: string, body?: unknown) {
  const response = await fetch("/api/auth/" + path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the fields and try again. Passwords need 10–128 characters.",
    );
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    accountRequest("me")
      .then((value) => {
        if (active) setUser(value);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function signout() {
    try {
      await accountRequest("signout", {});
      setUser(null);
      setError("");
    } catch {
      setError(
        "Could not sign out. Check the backend connection and try again.",
      );
    }
  }
  if (checking)
    return (
      <div
        className="grid min-h-screen place-items-center bg-[#120d20] text-pink-200"
        role="status"
      >
        Opening CodeQuest…
      </div>
    );
  return (
    <Context.Provider value={{ user, openAuth: () => setShow(true), signout }}>
      {error && (
        <p role="alert" className="bg-amber-950 p-4 text-amber-100">
          {error}
        </p>
      )}
      {show ? (
        <AuthPage
          onDone={(value) => {
            setUser(value);
            setShow(false);
            setError("");
          }}
          onClose={() => setShow(false)}
        />
      ) : user?.needs_display_name ? (
        <DisplayNamePage user={user} onDone={setUser} onSignout={signout} />
      ) : (
        children
      )}
    </Context.Provider>
  );
}

function DisplayNamePage({user,onDone,onSignout}:{user:User;onDone:(user:User)=>void;onSignout:()=>Promise<void>}) {
  const [alias,setAlias]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");
    try{
      const response=await fetch("/api/community/profile",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({owner_id:user.id,alias}),signal:AbortSignal.timeout(10000),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(typeof data.detail==="string"?data.detail:"Could not save the display name.");
      onDone(await accountRequest("me"));
    }catch(error){setError(error instanceof Error?error.message:"Please retry.");}
    finally{setBusy(false);}
  }
  return <main className="grid min-h-screen place-items-center bg-[#120d20] px-4 py-10 text-slate-100">
    <section className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#21162e] p-6 sm:p-9">
      <Code2 className="mb-6 text-pink-300" size={34}/>
      <p className="text-xs uppercase tracking-widest text-pink-300">Your account is ready</p>
      <h1 className="mb-4 mt-3 text-3xl font-bold">Choose your display name</h1>
      <p className="mb-6 text-sm leading-7 text-slate-300">Leaderboard participation is enabled automatically. Choose the public name shown with your XP, level and rank. Your email and sign-in name stay private.</p>
      <form onSubmit={save} className="space-y-5">
        <label className="block text-sm">Display name<input autoFocus required minLength={2} maxLength={24} autoComplete="nickname" value={alias} onChange={event=>setAlias(event.target.value)} disabled={busy} className="mt-2 block w-full rounded-xl border border-white/15 bg-[#120d20] px-4 py-3"/></label>
        <p className="text-xs leading-6 text-slate-400">Use 2–24 letters, numbers, spaces, underscores or hyphens. You can change this name later from the leaderboard.</p>
        {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-pink-300 px-5 py-3 font-semibold text-slate-950 disabled:opacity-40">{busy?"Saving…":"Save display name and continue"}</button>
      </form>
      <button disabled={busy} onClick={()=>void onSignout()} className="mt-5 text-sm text-slate-400">Sign out</button>
    </section>
  </main>;
}

function AuthPage({
  onDone,
  onClose,
}: {
  onDone: (value: User) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    if (mode === "signup" && fields.get("password") !== fields.get("confirm")) {
      setError("The passwords do not match.");
      setBusy(false);
      return;
    }
    try {
      onDone(
        await accountRequest(mode, {
          name: fields.get("name"),
          email: fields.get("email"),
          password: fields.get("password"),
        }),
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Cannot connect. Please start the backend and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const field =
    "mt-2 block w-full rounded-xl border border-white/15 bg-[#120d20] px-4 py-3 text-slate-100 outline-none focus:border-pink-300";
  return (
    <main className="min-h-screen bg-[#120d20] px-4 py-8 text-slate-100 sm:p-10">
      <div className="mx-auto max-w-6xl">
        <button
          onClick={onClose}
          disabled={busy}
          className="mb-6 text-sm text-pink-300 lg:mb-10"
        >
          ← Back to learning
        </button>
        <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-10">
          <section>
            <div className="mb-5 flex items-center gap-3 lg:mb-9">
              <span className="rounded-xl bg-pink-300 p-3 text-slate-950">
                <Code2 />
              </span>
              <span className="text-xl font-bold">
                CodeQuest<span className="text-pink-300">AI</span>
              </span>
            </div>
            <p className="mb-4 text-xs uppercase tracking-[.2em] text-violet-300">
              Your next level starts here
            </p>
            <h1 className="max-w-lg text-3xl font-bold leading-tight sm:text-5xl">
              A little curiosity.
              <br />
              <span className="text-pink-300">A lot of possibility.</span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-400 lg:mt-6 lg:text-base lg:leading-8">
              Learn Python one mission at a time. Save your learning progress
              and return to the concepts you want to practise.
            </p>
            <div className="mt-8 hidden gap-3 rounded-2xl border border-violet-300/20 bg-violet-400/10 p-5 lg:flex">
              <Sparkles className="shrink-0 text-violet-300" size={20} />
              <p className="text-sm leading-7 text-violet-100">
                Twelve beginner missions. Small checkpoints. A place to experiment
                with code.
              </p>
            </div>
          </section>
          <section className="rounded-3xl border border-white/10 bg-[#21162e] p-6 shadow-2xl sm:p-9">
            <div className="mb-7 flex rounded-xl bg-[#120d20] p-1">
              {(["signin", "signup"] as const).map((item) => (
                <button
                  key={item}
                  disabled={busy}
                  onClick={() => {
                    setMode(item);
                    setError("");
                  }}
                  aria-pressed={mode === item}
                  className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold ${mode === item ? "bg-pink-300/15 text-pink-200" : "text-slate-400"}`}
                >
                  {item === "signin" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>
            <h2 className="text-2xl font-semibold">
              {mode === "signin"
                ? "Welcome back, explorer."
                : "Create your account."}
            </h2>
            <p className="mb-6 mt-2 text-sm leading-7 text-slate-400">
              {mode === "signin"
                ? "Pick up your learning journey where you left off."
                : "Your first Python mission is waiting."}
            </p>
            <form key={mode} onSubmit={submit} className="space-y-5">
              {mode === "signup" && (
                <label className="block text-sm">
                  Your name
                  <input
                    name="name"
                    required
                    maxLength={60}
                    autoComplete="name"
                    className={field}
                  />
                </label>
              )}
              <label className="block text-sm">
                Email address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  className={field}
                />
              </label>
              <label className="block text-sm">
                Password
                <input
                  name="password"
                  type={visible ? "text" : "password"}
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  className={field}
                />
              </label>
              <button
                type="button"
                onClick={() => setVisible(!visible)}
                className="text-xs text-pink-300"
              >
                {visible ? "Hide password" : "Show password"}
              </button>
              {mode === "signup" && (
                <>
                  <p className="text-xs text-slate-400">
                    Use 10–128 characters. A long, unique passphrase works well.
                  </p>
                  <label className="block text-sm">
                    Confirm password
                    <input
                      name="confirm"
                      type={visible ? "text" : "password"}
                      required
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                      className={field}
                    />
                  </label>
                </>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-xl bg-amber-300/10 p-4 text-sm leading-7 text-amber-100"
                >
                  {error}
                </p>
              )}
              <button
                disabled={busy}
                className="w-full rounded-xl bg-pink-300 px-4 py-3 font-semibold text-slate-950 hover:bg-pink-200 disabled:opacity-50"
              >
                {busy
                  ? "Please wait…"
                  : mode === "signin"
                    ? "Sign in to CodeQuest"
                    : "Create account"}
              </button>
            </form>
            <button
              disabled={busy}
              onClick={onClose}
              className="mt-5 w-full text-sm text-slate-400"
            >
              Continue learning as a guest
            </button>
            <p className="mt-7 flex gap-2 text-xs leading-6 text-slate-400">
              <ShieldCheck size={17} className="shrink-0" />
              Guest progress stays separate. Your account saves lesson progress
              to this project's server.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

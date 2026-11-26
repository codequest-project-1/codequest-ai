import { useEffect, useRef, useState } from "react";
import { accountRequest, useAuth } from "../components/AuthProvider";

const guestKey = "codequest.drafts.v1";
// Serialize writes across workspace remounts as well as challenge switches.
let writes: Promise<unknown> = Promise.resolve();
// Retain failed/pending account edits while navigating within this page.
// Each identity has its own buffer; guest drafts never enter it.
const unsaved = new Map<string, Map<string, string>>();
const guestEdits = new Map<string, string>();
export function useDrafts() {
  const { user } = useAuth();
  const owner = user?.id;
  const values = useRef<Record<string, string>>({});
  const pending = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(true);
  const revision = useRef(0);
  const dirty = useRef(new Set<string>());
  const temporaryGuest = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);

  function flush() {
    if (!owner || !pending.current.size) return;
    const batch = [...pending.current];
    pending.current.clear();
    const version = revision.current;
    writes = writes.catch(() => {}).then(async () => {
      let failed = false;
      for (const [id, code] of batch) {
        try {
          await accountRequest("drafts/" + id, { owner_id: owner, code });
          if (unsaved.get(owner)?.get(id) === code) unsaved.get(owner)?.delete(id);
          if (values.current[id] === code) dirty.current.delete(id);
        } catch {
          // Preserve the latest edit rather than restoring an older failed write.
          if (!pending.current.has(id) && values.current[id] === code) pending.current.set(id, code);
          if (active.current) setStatus("Draft could not save. Keep this page open and retry.");
          failed = true;
        }
      }
      if (!failed && revision.current === version && !dirty.current.size) {
        if (active.current) setStatus("Saved to your account");
      }
    });
  }
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    async function load() {
      setError("");
      try {
        if (owner) {
          // A previous workspace may still be finishing its final save.
          await writes.catch(() => {});
          const data = await accountRequest("drafts?owner_id=" + encodeURIComponent(owner));
          if (!cancelled) {
            values.current = data;
            for (const [id, code] of unsaved.get(owner) || []) {
              values.current[id] = code;
              dirty.current.add(id);
              if (code.length <= 12000) pending.current.set(id, code);
            }
          }
        } else {
          const raw = JSON.parse(localStorage.getItem(guestKey) || "{}");
          if (!cancelled) values.current = { ...(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}), ...Object.fromEntries(guestEdits) };
        }
        if (!cancelled) {
          setReady(true);
          setStatus(owner ? (dirty.current.size ? "Draft could not save. Keep this page open and retry." : "Account drafts ready") : "Guest drafts saved in this browser");
        }
      } catch {
        if (!cancelled) setError("Cannot load saved drafts. Retry before editing so your existing work stays safe.");
      }
    }
    void load();
    return () => {
      cancelled = true;
      active.current = false;
      clearTimeout(timer.current);
      flush();
    };
  }, [owner, retry]);
  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (owner && dirty.current.size) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [owner]);

  function save(id: string, code: string) {
    values.current[id] = code;
    revision.current++;
    if (!owner) {
      guestEdits.set(id, code);
      if (temporaryGuest.current) {
        setStatus("Temporary draft in this page only. Copy your code before closing.");
        return;
      }
      try {
        localStorage.setItem(guestKey, JSON.stringify(values.current));
        guestEdits.clear();
        setStatus("Guest draft saved in this browser");
      } catch {
        setStatus("Browser storage is unavailable. Copy your code before leaving.");
      }
      return;
    }
    dirty.current.add(id);
    if (!unsaved.has(owner)) unsaved.set(owner, new Map());
    unsaved.get(owner)!.set(id, code);
    if (code.length > 12000) {
      pending.current.delete(id);
      setStatus("Over the 12,000-character limit. Shorten code to save.");
      return;
    }
    pending.current.set(id, code);
    setStatus("Saving draft…");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 500);
  }
  return {
    ready, error, status,
    continueTemporarily: !owner ? () => {
      values.current = Object.fromEntries(guestEdits);
      temporaryGuest.current = true;
      setError("");
      setReady(true);
      setStatus("Temporary draft in this page only. Copy your code before closing.");
    } : undefined,
    get: (id: string, starter: string) => typeof values.current[id] === "string" ? values.current[id] : starter,
    save,
    retry: () => { if (!ready) setRetry(x => x + 1); else { setStatus("Saving draft…"); flush(); } },
  };
}

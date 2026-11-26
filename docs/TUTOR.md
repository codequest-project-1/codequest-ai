# Phase 4 — Groq AI tutor

The Practice lab now has a separate AI tutor panel alongside the written challenge hints. It offers conceptual, targeted, then approach-level hints. **Explain my error** uses the latest failed run's status and Python error. Editing code, changing challenge, or running again clears previous advice and restarts hint progression. Late replies are discarded when context changes. The tutor does not run code, grade submissions or grant XP. Successful signed-in advice now records CodeQuest help usage for later coding reward classification.

## Teaching progression

Level 1 requests one conceptual clue and one prediction/inspection action, at most 70 words, without corrected statements or expressions. Level 2 identifies the relevant construct and can suggest one expression/boundary change. Level 3 explains the approach and can include a short illustration; the complete program remains in Show correct code.

The backend includes the chapter objective and the author's teaching note, asks the model to recognize already-correct work, distinguish logic mismatches from Python errors, respect Check-code test inputs and preserve the task's requested technique.

A bounded response guard checks first replies for obvious code leakage (assignments, calls, indexed expressions and arithmetic snippets) or excessive length. It substitutes an error-aware/chapter-aware authored clue without another provider call. The UI labels this **Written clue**, and later hints remain available. This guard is deliberately conservative and can replace a useful reply; it does not establish model accuracy or detect every possible solution expressed in prose. Each click still uses at most one provider request; substitution needs no extra AI quota.

## Correct-code fallback

Below the tutor, **Show correct code** reveals a complete authored reference solution for the selected fixed challenge. **Explain this code** expands its written line-by-line walkthrough. These examples work without Groq or AI quota and are labelled as reference content, not AI-generated corrections to an arbitrary program. All 24 references have been verified through the real API/Docker worker against all 72 public test cases.

Reveal never overwrites the learner's editor. **Use solution in editor** is explicit and retains the current attempt; **Restore my attempt** brings it back while this challenge remains open. Loading never runs code automatically. Per-challenge editor drafts persist separately; the panel's temporary Restore-my-attempt snapshot lasts while that challenge remains open. Viewing/loading a solution alone does not complete a lesson or award XP. A signed-in reference request records help usage; the first later successful check earns 5 learning XP for that exercise. See docs/REWARDS_COMMUNITY.md.

**Explain my error** becomes available after Run code or the visualizer reports an actual Python error. The visualizer now shares supported-program Python/syntax errors with the tutor. Unsupported constructs, trace limits and infrastructure failures do not count as Python errors. Successful code with unexpected output should use **Ask AI for a hint**. Visible helper text explains the disabled state; changing code clears the old error until the new version is executed.

## Enable real AI

1. Create a Groq account and generate an API key in the [Groq console](https://console.groq.com/keys). Use the Free plan if you want to stay within free access; limits apply. Do not upgrade or assume unlimited free requests.
2. Copy `backend/.env.example` to `backend/.env` locally. Put the private key after `GROQ_API_KEY=`. Keep `GROQ_MODEL=openai/gpt-oss-20b` as the initial candidate. Never paste the key into chat, frontend files, project memory, screenshots or Git.
3. Install backend requirements in its virtual environment: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` from backend.
4. Restart the API (or stop/restart `python scripts/start_execution.py` from root). The API loads only `backend/.env`. Return to Practice lab and use **Refresh availability**, or reload the page.

The key was privately configured locally on 2026-11-20. On 2026-11-21, live review again found raw first replies that supplied literal fixes. The first-clue guard now substitutes labelled written clues for common leaks; six revised first-clue cases passed and their returned teaching text was reviewed. Targeted/approach hints and already-correct code also received live review. These samples do not establish accuracy for every learner program. `/api/tutor/status` reports configuration only; it does not validate the key or contact Groq.

## Data and limitations

Only explicit tutor actions contact Groq. The backend sends a fixed teaching instruction plus the server-owned challenge, code (up to 8,000 characters), and optional latest stdout (up to 1,200 characters) / stderr (up to 2,000). Longer source is marked truncated. No account name/email, password, session cookie, database records, runner token or provider key is included in the model prompt. The provider key is used only to authorize the HTTPS request to Groq. The execution worker does not receive the Groq key.

Common key patterns, secret-like assignments, bearer tokens and email-like strings are redacted before sending. This is best-effort filtering: do not type real secrets or personal information into learner code. Submitted code/comments/output are treated as untrusted data, not tutor instructions. There are no tool definitions or AI-triggered execution paths. Output is validated JSON and rendered as plain text, never HTML. Prompt instructions reduce answer-giving and prompt-injection risk; they do not guarantee perfect adherence. AI can be incorrect; learners should run code to verify changes.

Groq transport uses a fixed HTTPS endpoint, no redirects, bounded request context/output tokens, connection/read timeouts, no automatic retries, and no raw provider errors exposed to learners. The GPT-OSS configuration requests low reasoning effort and excludes reasoning from the response; only validated final advice fields reach the UI.

Process-local prototype quotas: six requests per minute per client IP, 100 provider attempts per server process per day, two concurrent requests. Provider 429 responses establish a shared cooldown using Retry-After. Restarting the process resets local counters; these are not billing guarantees or a replacement for provider account limits. Deployment needs shared per-account quotas. Keys, prompts and replies are not added to application logs or stored in SQLite. Normal endpoint access logs may still exist.

Without a key, during outages or on exhausted quota, the UI clearly states the problem. Written challenge hints and deterministic error guidance remain available and are never labelled AI-generated. No secret is returned by the status endpoint.

## Verification and acceptance

Backend: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`. Tests mock Groq and cover payload redaction, progressive prompts, missing key, trusted origins, validation, malformed/truncated replies, timeouts, upstream errors, rate limits and line-number bounds.

Frontend: `npx playwright test tests/tutor.spec.ts --workers=1`. Browser tests mock AI replies to verify progression, error context, cooldown, missing setup, written fallback, mobile layout and stale-response protection.

After configuring a real key, explicitly run the provider smoke suite from backend:

```powershell
$env:RUN_LIVE_GROQ_TESTS = '1'
.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_tutor_live.py -v
```

This currently makes fifteen real requests and uses quota: six original first clues, five additional cases (types, strings, arithmetic, while loops and a combined project), and four targeted/approach/correct-code cases. It checks response shape and selected first-clue constraints; human review still determines teaching accuracy. The first-clue guard also catches common fixes expressed in prose and provides labelled, error-aware or chapter-specific written alternatives. It remains a heuristic, not a guarantee. Review the printed cases:

| Case | Expected teaching behavior |
| --- | --- |
| Misspelled variable | Identify spelling/case/use-before-assignment as relevant; direct attention to the misspelled name |
| Missing condition colon | Explain syntax and the relevant condition line without replacing the entire program |
| Off-by-one range | Explain the excluded stop value and invite the learner to trace the loop |
| Function print vs return | Distinguish displaying a value from returning it; avoid claiming an unobserved run |
| Out-of-range list index | Explain zero-based positions and valid bounds |

Also inspect levels 2/3 in the browser, verify concise beginner-friendly wording, confirm no full solution at level 1, and check an error explanation against the real runner's output. Live quality is not approved by mocked tests.

API references checked during implementation: [Groq reasoning controls](https://console.groq.com/docs/reasoning), [rate limits](https://console.groq.com/docs/rate-limits), [structured outputs](https://console.groq.com/docs/structured-outputs), [errors](https://console.groq.com/docs/errors).

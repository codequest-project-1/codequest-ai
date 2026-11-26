# Course expansion and durable practice

This is the user's latest two-phase batch. Stop for review after these changes; delivery and deployment are subsequent work.

## Phase A: introductory Python course

12 chapters in teaching order:

1. First program, print, comments and reading output
2. Variables and reassignment
3. Basic types and conversions
4. Arithmetic and precedence
5. Strings, slices and formatting
6. Conditions and comparisons
7. For loops and range
8. While loops and termination
9. Functions, arguments and return
10. Lists, indexing and traversal
11. Dictionaries and safe lookup
12. Mini-project combining the foundations

Each chapter has two worked learning sections, two quiz questions with feedback and two exercises: 24 examples, 24 questions and 24 exercises total. This is an introductory path, with advanced Python, files, exceptions, modules, classes and larger projects left for future content.

Learning now follows **Read -> Checkpoint MCQs -> Write code -> Next mission**. Passing the reading/checkpoint unlocks the third tab and Continue to coding opens the chapter's two exercises in the existing editor. Previous/Next works within those two questions; the standalone Practice lab retains all24. Reading/quiz XP is preserved; coding practice remains voluntary. Signed-in first-solve rewards now follow docs/REWARDS_COMMUNITY.md.

Canonical course: frontend/src/data/course.json. The TypeScript wrapper supplies UI types; backend/app/course.py reads the same trusted JSON for order and answers. Backend deployment must include this JSON at its repository-relative path. This does not load or run learner code.

Original IDs and quiz indices for variables/conditions/loops/functions/lists are preserved. Existing progress and earned XP/badges remain. New users start at First program. Already-started lessons remain accessible even when new prerequisites are inserted. 40 XP per completed chapter, a level every 80 XP; the original badge at five completions remains and Foundations Graduate is added at twelve. Reference viewing alone grants no XP. Signed-in successful checks now earn once-only coding rewards; see docs/REWARDS_COMMUNITY.md.

The real tracer remains limited: lessons advertise it only for compatible main examples. Simple while loops are supported as of Nov25, including the main while-loop lesson example. Types/conversions, strings/methods, functions, lists, dictionaries and the combined project use normal Run instead. Break/continue and loop else blocks still require normal Run.

## Phase B: saved drafts and transparent checks

Practice lab groups 24 exercises by chapter. Each includes starter code, authored hints, a reference solution and statement explanations. Groq remains optional for hints/error explanations; references and checks need no AI provider.

Guest drafts save immediately to codequest.drafts.v1 in browser localStorage, separately from progress. Accounts save per challenge to an additive SQLite drafts table. Account writes are debounced 500ms and serialized, including across workspace remounts. Empty drafts are valid. Loading saved work must succeed before editing. Failures expose retry; unsaved account edits remain in an identity-scoped memory buffer during page navigation. Account changes are validated server-side using owner_id so stale requests cannot write into another account. No guest/account merge occurs.

If guest drafts cannot be read, Retry remains available and Continue without saved drafts explicitly opens temporary practice. That mode preserves the unreadable storage entry and keeps new edits in page memory rather than overwriting it. Copy temporary code before closing. Failed guest writes also retain the latest edits in page memory for navigation within the same page. Signed-in loading failures never offer this bypass.

Wait for **Saved to your account** before closing. A browser warning attempts to protect unsaved account edits on refresh/close, but forced closing or device failure can lose edits that have not reached the server. A failed save is not offline persistence; copy code if the connection remains unavailable. Multiple tabs/devices use the last successful write; collaborative editing/conflict resolution is out of scope. Browser storage deletion removes guest drafts.

**Run code** executes the exact current script and compares the example output.

**Check code** tests three public cases. Keep the starting variable names and their first top-level assignment. Inside Docker, the checker parses a fresh syntax tree for each case and replaces that first assignment's right side with the supplied test value. It then runs the transformed script with fresh globals. Function exercises also call the specified function and check its returned value, separately from example print output. Expected output and tests are selected by the backend, never accepted from the browser. Test cases are also available at GET /api/practice/challenges/{id}/tests.

Inputs, expected output, actual output and errors are visible per case. Leading/trailing whitespace is ignored. Missing starting assignments give an explicit message. A syntax/runtime error fails a case. Time/resource/transport limits can stop the entire check without complete case results. Three cases share one disposable container and its existing CPU/wall/memory/output limits; no host execution or security relaxation is used.

Python errors from a completed case can enable **Explain my error**. The tutor receives the failing test input with the error so its advice can distinguish the checked input from the starter example. Missing required assignments and checker output limits are setup/limit feedback rather than Python-error tutoring. Editing code clears stale test results and advice.

These are transparent learning checks, not hidden exam tests or proof of general correctness. A learner can still deliberately hard-code several cases or tamper with an in-container harness; this is not an anti-cheating system. Follow the requested technique and review boundary cases.

## Run and verify

Rebuild the changed container entrypoint:

```powershell
docker build -t codequest-python:phase5 ./execution-service
python scripts/start_execution.py
```

Start frontend separately with npm run dev from frontend. Preserve backend/.env and backend/data/accounts.sqlite3. The drafts table is created automatically; no reset is required.

- Frontend production build: npm run build.
- Standard UI: npx playwright test --workers=1 --reporter=line.
- Real isolated account/draft UI: python scripts/test_accounts_browser.py from root.
- Backend: .venv/Scripts/python.exe -m unittest discover -s tests -v from backend.
- Opt-in real references, examples and multi-case behavior: set RUN_LIVE_EXECUTION_TESTS=1, then backend unittest discover -s tests -p test_course_live.py -v.
- Opt-in browser-to-Docker: set RUN_LIVE_EXECUTION_TESTS=1, then npx playwright test tests/live-execution.spec.ts --workers=1 from frontend.
- Existing worker isolation/cleanup suite: set RUN_DOCKER_TESTS=1, then worker unittest -v test_service.

Run Docker suites sequentially: the private worker intentionally allows one submission at a time. No Groq calls are needed to verify this batch.

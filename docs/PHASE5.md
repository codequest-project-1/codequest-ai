# Phase 5 — visualization and rewards

## Real Python traces

In Practice lab, enter code and use **Visualize this code** below the tutor. Step backward/forward, Play/Pause or Restart trace. Variables, conditions and loops lessons also have a **Visualize code** tab for the worked example.

The trace comes from sys.settrace during real Python execution inside a restricted Docker container. It is not AI-generated. Each snapshot shows variables and output after the highlighted statement executes, with changed values highlighted. Conditions report the chosen branch; range loops show iterations and exit. Runtime errors retain partial snapshots and the stopping line. Editing source invalidates the trace and late replies.

Supported: simple scalar assignments, augmented assignments, arithmetic, comparisons/boolean expressions, if/elif/else, for loops directly over range(), while loops, and print. While support was added on Nov25: every condition check shows whether the body is entered or the loop finishes. The 60-step limit also stops nonterminating traces. Put each statement on its own line. Functions, imports, break/continue, loop else blocks, lists/dicts/sets, attributes, comprehensions, classes and arbitrary calls are rejected before execution in trace mode. Normal Run code remains available separately inside Docker.

Trace limits: 400 AST nodes, eight assigned names of at most 32 characters, short literals (100 characters), 60 steps, 2,000 output characters, and a bounded serialized snapshot payload. Values are shortened to 64 display characters. Partial traces are labelled when limits are reached. Existing Docker resource restrictions remain unchanged. The trace transport budget is 64 KB; ordinary execution keeps its 16 KB output budget. Heavy programs can reach Docker limits first.

FastAPI forwards source and validates returned trace JSON. `execution-service/sandbox.py` is copied into the container; parsing/compiling/executing learner source for tracing happens there only. Never import the harness to run user programs on the host.

## Rewards and unlocks

- Complete reading and both quiz questions to complete a lesson.
- Each completed lesson contributes **40 XP**, including previously completed lessons. Repeats cannot add duplicate XP.
- Every **80 XP** advances one level, starting at level 1. Five missions total 200 XP, reaching level 3.
- Badges: **First Quest** for one completed mission, **Building Momentum** for three, **Python Pathfinder** for five.
- New learners unlock lessons in order. Previously started lessons remain accessible to preserve old progress. Practice stays open for experimentation.

Rewards derive from stored completion events instead of a client-provided XP balance. The backend now checks submitted account quiz answers, enforces prerequisites, merges events transactionally and exposes `/api/auth/rewards`. No database migration/reset is required. Guest rewards derive from local browser progress and never overwrite account data.

These are educational rewards, not secure exam scores: reading is self-marked, questions are visible and legacy passed answers are preserved. Practice output matching grants no XP in this phase. Streaks, leaderboards and challenge rewards are deferred.

## Setup and tests

With Docker Desktop running, build the updated image from root:

```powershell
docker build -t codequest-python:phase5 ./execution-service
```

Restart the API/worker with `python scripts/start_execution.py`, and run the frontend normally. Existing accounts and backend .env remain unchanged. The older phase3 image can remain installed.

- Backend: from backend, `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`.
- Worker: from execution-service, set RUN_DOCKER_TESTS=1 then `.\.venv\Scripts\python.exe -m unittest -v test_service`. This runs actual snapshots, branch/loop/error/unsupported/limit checks plus execution/isolation regression.
- Browser: from frontend, `npx playwright test --workers=1`.
- Live browser: set RUN_LIVE_EXECUTION_TESTS=1, then `npx playwright test tests/live-execution.spec.ts`.
- Accounts/rewards: with Vite running, `python scripts/test_accounts_browser.py` from root uses an isolated temporary account database.

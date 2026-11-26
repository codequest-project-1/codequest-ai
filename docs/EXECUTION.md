# Phase 3 execution setup

The Practice lab has a Monaco Python editor, 24 beginner challenges with example runs and three public test cases each, authored hints, rule-based error guidance and a separate Groq tutor panel. Phase 5 adds real bounded tracing in the same restricted container architecture. The current image is `codequest-python:phase5`; see `docs/PHASE5.md` for supported code and trace limits. AI does not generate the trace.

## Current machine status

Docker Desktop is installed and running with Linux containers. The execution image has been built. Real Docker checks passed for Python output/errors, runaway loops, wall timeout, output flooding, non-root UID, absent worker secrets, read-only root, blocked external network, effective memory/CPU/PID limits, and container cleanup. A browser test also submitted actual code through the editor, API and worker, verified matching output, then verified a friendly NameError explanation. These checks validate this local configuration; they do not certify a public sandbox.

## Start again after restarting the computer

Open Docker Desktop and wait for Engine running. From the project root, run:

```powershell
python scripts/start_execution.py
```

This starts both the learning API and the private worker with a temporary connection token. Leave that terminal open. Start the frontend in another terminal with `cd frontend` then `npm run dev`. If ports 8000/8001 are already occupied, stop the older project terminals with Ctrl+C first. The script detects the per-user Docker installation path and does not print or store the connection token. Use Ctrl+C in its terminal to stop both services.

## Local architecture

Worker recovery: cleanup failures now retain the shared authentication token and record the exact pending container UUID. A subsequent request must confirm removal before new learner code may run. Cleanup failure does not disable the shared token permanently. `/api/practice/status` checks the authenticated worker and Docker readiness. Errors now distinguish busy worker, mismatched connection, Docker offline, missing image and pending cleanup. Restart the API and worker together with `python scripts/start_execution.py` when a connection mismatch is reported.

The API transport timeout is 30 seconds and frontend wait is 35 seconds, allowing readiness and cleanup overhead; learner code still has the same 5-second container wall timeout and CPU/memory restrictions.

Browser → FastAPI on 127.0.0.1:8000 → authenticated worker on 127.0.0.1:8001 → disposable Linux container.

The frontend uses Vite's `/api` proxy. In a production build, configure an equivalent same-origin reverse proxy. Only the worker has Docker access. It receives code, not API tokens, lesson data or host folders. Docker CLI uses a fixed argument list; source is supplied on standard input. Per submission: no network, read-only root filesystem, non-root UID, no added capabilities, no-new-privileges, 128 MB memory, 0.5 CPU, 32 PIDs, 2-second CPU limit, 5-second wall limit, 16 KB combined output, and a 16 MB disposable tmpfs. Containers are removed after success/error/timeout/output overflow.

This is a local teaching prototype, not a public multi-tenant execution platform. Before public deployment use a dedicated runner machine/VM, stronger sandboxing, authentication, per-user request/body quotas, monitoring and an independent isolation review. Do not expose the worker or Docker daemon publicly. Keep Docker and its runtime patched. Container restrictions reduce exposure but are not a proof of isolation.

## Setup once

Install Docker Desktop with Linux containers and start its engine. Installation can require virtualization support and a restart. Then from the project root:

```powershell
docker build -t codequest-python:phase5 ./execution-service
cd execution-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Create a random token (at least 32 characters) in PowerShell:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Keep it private. Paste the same token into the prompt in each of the next two terminals. The services read it from their environment; it never belongs in frontend code or source control.

## Terminal 1: execution worker

From `execution-service/`:

```powershell
$env:RUNNER_TOKEN = Read-Host 'Paste the private runner token'
.\.venv\Scripts\python.exe -m uvicorn service:app --host 127.0.0.1 --port 8001
```

## Terminal 2: learning API

From `backend/` (install its requirements into a virtual environment as described in README first):

```powershell
$env:RUNNER_TOKEN = Read-Host 'Paste the same private runner token'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Restart an already running backend so it receives the token. Use Ctrl+C in each terminal to stop that service.

## Terminal 3: frontend

From `frontend/`:

```powershell
npm install
npm run dev
```

Open the address Vite prints and choose Practice lab. Drafts now persist per challenge in guest browser storage or the signed-in account; wait for the saved indicator before closing. input() is not supported: source uses stdin and no interactive input is supplied. Run compares stdout with the visible example. Check code tries three public cases using container-only input substitution or function calls (outer whitespace ignored); it does not prove the technique used or general correctness. See docs/COURSE_EXPANSION.md for draft recovery and checking rules. Run code does not award XP. Signed-in Check code can now earn a once-only coding reward; lesson unlocks still depend on reading/MCQs. See docs/REWARDS_COMMUNITY.md.

## Verification

Install `requirements-dev.txt` in each Python virtual environment before running its tests (this adds the HTTP test client).

From `backend/`: `python -m unittest discover -s tests -v`.

From `execution-service/`: `python -m unittest -v test_service` checks authentication, fail-closed behavior, and container argument restrictions without running code.

After Docker setup, explicitly run the real integration suite from `execution-service/`:

```powershell
$env:RUN_DOCKER_TESTS = '1'
.\.venv\Scripts\python.exe -m unittest -v test_service
```

It checks output, Python errors, runaway loops, output flooding, non-root UID, absent worker secrets, read-only root, and blocked external network. Also verify resource limits and container cleanup on the target Docker engine before presenting execution as ready. UI tests mock the execution response and do not prove isolation.

The optional live browser test uses real execution: set `$env:RUN_LIVE_EXECUTION_TESTS = '1'` and run `npx playwright test tests/live-execution.spec.ts` from `frontend/` while all services are running.

Implementation reference: https://docs.docker.com/engine/containers/run/

# CodeQuest AI

An interactive, gamified Python-learning platform for beginners. This repository is intentionally being developed in reviewable phases.

## Current review: coding rewards and community progress

Signed-in learners now earn coding XP after all three checks pass: **30 XP without CodeQuest hints, 25 XP with hints, or 5 learning XP after viewing the reference**, once per exercise. Existing lesson XP is preserved. Home base shows daily goals, streaks, chapter mastery and personal solve statistics. **Leaderboard** is enabled automatically after the post-signup display-name step and shows only the top three plus your own rank; equal XP shares a rank. **Weekly quest** rotates a fresh authored variant each Monday in IST. See [reward rules and privacy](docs/REWARDS_COMMUNITY.md).

## Course expansion and durable practice

The latest two-phase batch adds **12 chapters, 24 worked examples, 24 quiz questions and 24 coding exercises**. Practice includes per-challenge saved drafts, three public test cases per exercise, reference solutions and line explanations. Read [the expansion guide](docs/COURSE_EXPANSION.md) for scope, testing and limits. Review this batch before starting delivery/deployment.

## Phase 5 - Visualization and rewards

Trace supported Python code in Practice lab or the variables/conditions/loops lessons, with highlighted executed lines, variable changes, branch/loop explanations, output and playback controls. Complete lessons for 40 XP each, levels every 80 XP, four badges and sequential lesson unlocks. Rewards persist with account progress (or guest browser progress), and repeats never duplicate XP. See [Phase 5 scope and tests](docs/PHASE5.md). Build `codequest-python:phase5` before restarting the worker.

## Phase 4 - AI tutoring (live smoke verified; teaching refinement remains)

The Practice lab includes three-level contextual AI hints and an **Explain my error** action through Groq. Written hints remain separate. The locally configured key passed five real provider checks; first-level clue restraint and broader teaching review remain refinements. See [AI tutor setup](docs/TUTOR.md); the key belongs only in `backend/.env`, never frontend code.

If hints are not enough, **Show correct code** reveals a tested reference solution for any of the 24 current challenges. **Explain this code** opens a line-by-line walkthrough. Learners can load the solution into the editor and restore their attempt; nothing runs automatically and viewing it grants no XP. This authored fallback works without Groq.

## Phase 3 - Coding practice (local execution verified)

Choose **Practice lab** for a Monaco Python editor, 24 challenges, progressive written hints, output comparison and friendly explanations of common errors. FastAPI forwards code only to a separate authenticated Docker worker. Real execution, configured isolation/resource limits and browser integration have now been verified on this local Docker installation. See [execution instructions](docs/EXECUTION.md) for setup and restart commands. With Docker running and dependencies installed, `python scripts/start_execution.py` starts the API and worker together.

The React + Vite + Tailwind frontend has a dashboard and a 12-chapter introductory path: first program, variables, types, operators, strings, conditions, for loops, while loops, functions, lists, dictionaries and a mini-project. Each chapter includes two worked learning sections, two quiz questions, retry feedback and authored hints. FastAPI owns accounts, validated lesson progress, practice output comparison and AI/runner integrations.

Guest progress is stored in localStorage on this browser and origin. Use the same address (localhost and 127.0.0.1 have separate storage). Completion requires marking the reading explored and passing both questions. Progress is a learning convenience, not secure assessment evidence. Clearing browser storage clears guest progress.

## Sign up and sign in

Use **Sign in / Sign up** in the header to create an account or return to one. Account progress, drafts and XP use local SQLite by default, or Neon PostgreSQL when the backend's private `DATABASE_URL` is configured. Switching databases does not migrate existing local accounts. Session cookies are HTTP-only and passwords are stored as salted hashes. See [account behavior and testing](docs/ACCOUNTS.md) and [Neon setup](docs/NEON.md).

## Project memory

On a fresh clone, copy [PROJECT_MEMORY.example.md](PROJECT_MEMORY.example.md) to `PROJECT_MEMORY.md`. The full project journal stays local; shared architecture and setup decisions belong in the versioned documentation. [AGENTS.md](AGENTS.md) instructs future coding sessions to read and update the journal after project work. Keep passwords, API keys, tokens and real account details out of it.

For team setup, feature branches and pull requests, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Run locally

For the separate online setup, see [deployment instructions](docs/DEPLOYMENT.md). It uses HTTPS, persistent account storage and a dedicated private gVisor/Docker execution host; a static website upload alone does not provide the coding features.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL Vite prints (usually `http://localhost:5173`).

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The health check is at `http://localhost:8000/api/health`.

## Structure

```text
frontend/       React learning experience and reusable UI components
backend/        FastAPI accounts, progress, AI and runner integration
execution-service/  Private Docker execution worker and trace harness
docs/           Scope, architecture and phase roadmap
```

See [the phase roadmap](docs/PHASE_ROADMAP.md) before expanding the scope.

## Verification

Latest polish adds keyboard skip navigation and visible focus, clearer secondary text, temporary guest practice when saved drafts cannot be read, and shared Run/Check/Visualize busy controls. Tutor prompts now use chapter goals and a conservative first-clue guard; authored substitutions carry a Written clue label. See docs/TUTOR.md. Vite remains on major 6 with the 6.4.6 security update; Monaco's DOMPurify dependency is overridden to 3.4.18 within major 3.

Run `npm run build` and `npx playwright test` from frontend. Checks cover lessons, quiz feedback, hints, XP/unlocks, duplicate prevention, refresh persistence, trace playback, unsupported-code handling and responsive layout. Real account and container integration suites are documented in docs/ACCOUNTS.md and docs/PHASE5.md.

Browser checks use installed Microsoft Edge. Start the frontend first, then run `npx playwright test` from `frontend/`.

The visualizer traces a documented limited Python subset, not arbitrary programs. Functions/lists visualization, deployment and final assessment materials are later work. Written challenge hints and deterministic error guidance are separate from Groq-generated advice.

The original PDF was not accessible at `/mnt/data/CodeQuest_AI_Project_Brief.pdf` on this Windows host. The Phase 1 scope follows the user's current brief and the referenced conversation; the PDF can be reconciled when available.

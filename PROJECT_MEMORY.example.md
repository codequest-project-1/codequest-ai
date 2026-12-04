# CodeQuest AI — local project memory

Copy this file to `PROJECT_MEMORY.md` on a fresh clone and update that local file after each work session. Put decisions that teammates need in the shared documentation as well. Never record credentials, cookies, account records or real database contents.

## Product and current behavior

- Beginner-first Python learning: 12 chapters, 24 worked examples, 24 quiz questions and 24 coding exercises.
- Reading → quiz → coding flow, saved drafts, authored hints, reference solutions and line explanations.
- Groq tutor with progressive hints and beginner-friendly error explanations. Provider configuration stays in `backend/.env`; the authored teaching support works without a key.
- Bounded visualization supports scalar assignments, arithmetic, conditions, range loops, simple while loops and print. It does not trace arbitrary Python.
- Accounts, lesson/coding XP, levels, mastery, daily goals, IST streaks and rotating weekly quests.
- Automatic leaderboard participation after choosing a display name; top three plus the current learner's own rank only.
- Sunset palette: plum, pink, violet and peach; original CSS scenery with no borrowed character artwork.

## Architecture and constraints

- `frontend/`: React, TypeScript, Vite, Tailwind and Monaco.
- `backend/`: FastAPI accounts, progress, course, tutor and runner integration. SQLite is the local default; a private `DATABASE_URL` selects PostgreSQL/Neon. See `docs/NEON.md`. Existing local data is not automatically migrated.
- `execution-service/`: private authenticated worker with Docker access. Student code runs only in restricted disposable containers, never inside the API or directly on the host.
- Deployment preparation is in `Dockerfile`, `deploy/` and `docs/DEPLOYMENT.md`: same-origin frontend/API behind HTTPS, persistent database volume and a separate private gVisor/Docker runner VM. Production requires sign-in for execution/AI and uses durable execution quotas; local guest execution remains available.
- Local ports: frontend 5173, API 8000, private worker 8001. `scripts/start_execution.py` starts API and worker with a temporary shared token.
- Setup and verification: README plus `docs/EXECUTION.md`, `docs/ACCOUNTS.md`, `docs/TUTOR.md`, `docs/COURSE_EXPANSION.md` and `docs/REWARDS_COMMUNITY.md`.

## Working agreement and future scope

- Read `AGENTS.md`; preserve existing changes and work in reviewable batches.
- Keep `.env`, `.env.local`, `.neon`, local agent configuration, databases, dependencies, build/test output and local reports out of Git.
- Public source hosting does not deploy the application. Deployment was requested on Nov27; confirm actual hosting selection and live verification in local memory before claiming the site is online. Broader tracing, interactive input and account recovery remain separate scope.
- Record only checks actually performed in this clone; earlier development results do not establish that this machine is configured correctly.

## Latest local session

- Changes:
- Verification performed and results:
- Limitations:
- Next steps:

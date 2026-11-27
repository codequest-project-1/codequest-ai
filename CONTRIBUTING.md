# Working together on CodeQuest AI

Use your own GitHub account. An organization owner can invite teammates through **Organization → People → Invite member**. Give project contributors **Write** access to this repository through a team or **Repository Settings → Collaborators and teams**. Keep owner/admin access limited to people who manage the project.

## First setup

1. Clone the repository and copy `PROJECT_MEMORY.example.md` to `PROJECT_MEMORY.md`.
2. Install the frontend dependencies with `npm ci` inside `frontend/`.
3. Use Python 3.11 or newer (deployment uses 3.13). Create separate `.venv` environments inside `backend/` and `execution-service/`, then install each folder's `requirements-dev.txt` with that environment's Python.
4. Follow `docs/EXECUTION.md` to build `codequest-python:phase5`. Start Docker Desktop, then run `python scripts/start_execution.py` from the project root.
5. Start `npm run dev` inside `frontend/` in a second terminal. Optional AI setup is in `docs/TUTOR.md`.

Every teammate uses their own local database and optional Groq key. Never share `.env`, runner tokens, cookies or account databases through commits or issues. Generated reports and personal working files remain local too.

## A branch for each change

From the project root:

```powershell
git switch main
git pull --ff-only
git switch -c feature/short-description
```

Make a focused change, run the relevant checks, inspect `git diff` and stage only the intended files. Then commit and push the branch:

```powershell
git add path/to/changed-file
git commit -m "Describe the change"
git push -u origin feature/short-description
```

Open a pull request to `main` and ask a teammate to review it. Describe the resulting behavior, the checks you actually ran and any remaining limitation. Pull the merged `main` before starting the next change. Coordinate ownership before editing the same component.

## Checks

- Frontend: `npm run build` and relevant Playwright tests from `frontend/`; Vite must be running for the browser suite.
- API: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` from `backend/`.
- Worker: `.\.venv\Scripts\python.exe -m unittest -v test_service` from `execution-service/`.
- Account/browser and live Docker/Groq tests have additional setup and opt-in flags documented in `docs/ACCOUNTS.md`, `docs/EXECUTION.md` and `docs/TUTOR.md`. Use isolated test databases, and avoid unnecessary provider calls.

UI mocks do not verify container isolation. Preserve the separate restricted Docker runner and its limits; never add a host-execution fallback. Public repository access is for viewing source, not permission to expose the worker or deploy the application.

# CodeQuest AI working agreement

- Before working in this project, read `PROJECT_MEMORY.md` for the product brief, accepted decisions, current status and unresolved work.
- On a fresh clone, copy `PROJECT_MEMORY.example.md` to `PROJECT_MEMORY.md` first. The full local journal is ignored because it contains machine-specific working history. Keep shared product decisions and setup instructions in the versioned documentation.
- At the end of every project work session, update `PROJECT_MEMORY.md` with changes, decisions, verification results, limitations and next steps. For questions or planning, record any material new decision; do not claim unperformed work or tests.
- Keep the memory concise but complete enough for another session to continue. Preserve important history and correct stale current-state statements.
- Never put passwords, API keys, runner tokens, cookies, personal account data or database contents into memory or source control.
- Build incrementally and stop at review gates. The user prefers two phases per batch. Read current status in PROJECT_MEMORY.md rather than assuming older phase notes still apply. Do not create new reports, PPTs, demo scripts or viva packs without a new request. The separately requested Word/PDF report is complete.
- Student Python must run only inside the separate restricted Docker runner. Never fall back to execution inside FastAPI or directly on the host.
- Preserve user edits. Use the existing React/Vite/Tailwind and FastAPI architecture. Explain user-facing changes simply.
- Latest leaderboard rule: automatic participation after choosing a display name following signup; display only the top three and the current learner's rank. No opt-in toggle or extended top-ten/top-twenty list. Existing account data/XP must remain intact.
- Current deployment authorization: deploy the existing project using FREE HOSTING ONLY (Dec1 decision). Deployment preparation is implemented; provider account access and hostname selection are pending. Do not upgrade to a paid account, purchase a domain, or provision paid/trial-credit-only resources. Use the separate private execution host with gVisor in production; do not weaken it to work around unavailable hosting. Advanced optional features (input, account recovery, arbitrary tracing) remain outside this batch.

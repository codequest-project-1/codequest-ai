# CodeQuest AI delivery roadmap

## Product goal

CodeQuest AI teaches beginner Python through short lessons, checks understanding with quizzes, helps students interpret mistakes, and makes a limited set of program states visible. The visual language is approximately 70% focused learning product and 30% game-inspired reward system.

## Folder agreement

| Folder | Owns | Does not own |
| --- | --- | --- |
| `frontend/` | Learner UI, local interaction state, API client | Code execution, API secrets, database access |
| `backend/app/` | REST endpoints, validation, lesson/progress domain logic | Running untrusted student programs in-process |
| `execution-service/` (Phase 3) | Isolated, disposable program execution only | Main API, user records, API tokens |
| `docs/` | Architecture, scope and team handoff notes | Runtime implementation |

## Phases

### Phase 1 - Foundation and sample lesson (complete)

- React + Vite + Tailwind interface foundation
- FastAPI service boundary with a health route
- Navigation shell, XP/progress framing and one Python Variables lesson mock
- Local-only interactions for Explore, Checkpoint and Visualize

**Review gate:** approve the information architecture and visual direction before connecting real content or APIs.

### Phase 2 - Authentic learning content (implemented; review gate)

- Add five carefully written Python lessons: variables, conditions, loops, functions and lists
- Build reusable lesson, quiz and progress data models
- Add short, validated quiz content and a learner dashboard
- Guest progress persists in browser localStorage. Accounts and server-side lesson progress were added after Phase 3 using local SQLite, hashed passwords and cookie sessions; see `docs/ACCOUNTS.md`.

**Review gate:** review lesson clarity, quiz feedback and saved guest progress before starting isolated execution. Phase 2 content is typed static data in `frontend/src/data/lessons.ts`; progress validation is in `frontend/src/lib/progress.ts`. FastAPI remains a separate health-only service. No learner code is evaluated.

### Phase 3 - Practice and isolated execution (local verification complete; review gate)

- Add Monaco editor and challenge/test-case UI
- Put execution in a separate service with no shared filesystem, no network, strict CPU/memory/time limits, non-root runtime, ephemeral containers and request quotas
- Keep execution service credentials separate from the main API; never use `eval` or execute learner code inside FastAPI

The Practice lab provides five visible-output challenges, Monaco, authored progressive hints and rule-based error guidance. The separate private worker is in `execution-service/`. Docker setup, real execution/isolation/resource-limit checks and browser-to-runner integration now pass locally. See `docs/EXECUTION.md`. Pause at this review gate before Phase 4 Groq tutoring.

### Phase 4 - AI tutor (live smoke verified; teaching refinement remains)

Groq integration uses `openai/gpt-oss-20b` as the configurable model. The Practice lab supports contextual hints/error explanations, bounded/sanitized input, quotas and unavailable-provider handling. A private key is configured and five live provider cases passed on 2026-11-20. First-level clue restraint and broader teaching review remain refinements. The user subsequently authorized Phase 5; see `docs/TUTOR.md` for setup and evaluation.

- Send minimal challenge context and sanitized errors to an LLM through the backend only
- Use progressive hints: concept clue, targeted clue, then optional explanation
- Make AI responses explain rather than silently supply a solution; add rate limits and audit-safe logs

### Phase 5 - Limited trace visualization and gamification (implemented; review gate)

- Trace variables, branches and simple loops only for a supported Python subset
- Clearly label unsupported code and fall back to a friendly explanation
- Connect XP, lesson unlocks and badges to verified completion events

Implemented real restricted-container traces for the documented Python subset, playback controls in Practice lab and supported lessons, 40 XP per completed lesson, 80-XP levels, three badges and sequential lesson unlocks. Account quiz answers are server-checked; guest progress stays local. Existing progress is preserved. Streaks and challenge rewards are deferred. See `docs/PHASE5.md`; review before Phase 6 deployment and final delivery.

### Latest two-phase batch - Course depth + durable practice (implemented; review gate)

The user requested two phases together after reviewing the five-chapter limit.

- A: expand to twelve introductory chapters, each with two worked learning sections, two quiz questions and two exercises. Preserve original progress/XP.
- B: save per-challenge guest/account drafts and add three public test cases to every exercise, with all learner parsing/execution kept inside Docker.

See docs/COURSE_EXPANSION.md for current behavior, test commands and limitations. Stop for review here; earlier five-lesson descriptions above record the initial implementation.

### Phase 6 - Integration and teaching QA (local review complete)

The user's latest scope is testing, UI polish and improved AI teaching only. The report, presentation, demo/viva packs and deployment are deferred. Current QA covers the complete guest learning flow, real-account chapter coding and drafts, execution/trace isolation, all authored examples/reference cases, keyboard/narrow layouts and live Groq teaching samples. See PROJECT_MEMORY.md for exact results and limits.

### Nov22 review batch - Coding rewards and community

- A: persistent coding XP based on CodeQuest help history, once-only awards and chapter mastery.
- B: automatic all-time leaderboard after display-name setup, personal summaries, daily goals/streaks and rotating authored weekly quests. Home shows the top three and own rank, with full standings/settings opened through View leaderboard.

Implemented for local review; see docs/REWARDS_COMMUNITY.md and PROJECT_MEMORY.md. Assessment materials and deployment remain deferred.

### Nov22 final local verification and theme review

Authorized: complete local testing, sunset-theme review and expanded AI teaching checks. Includes updated navigation tests, account/signup/name-setup layouts, recoverable summary errors and beginner clues across the expanded course. See PROJECT_MEMORY.md for actual results and remaining prototype limits. Optional advanced features are outside this QA batch.

### Delivery and deployment (deferred)

- Public hosting, deployment configuration and production execution-host review
- HTTPS, persistent storage/backups, monitoring and shared production quotas
- Screenshots, report architecture diagram, test cases and final presentation

## One-week team split

| Person | Main ownership | Daily handoff |
| --- | --- | --- |
| 1 | Frontend and visual learning flows | Screens + API contract notes |
| 2 | Backend, data and isolated-execution design | Endpoint/test notes |
| 3 | Lesson content, tutor rubric, QA and demo assets | Content/test matrix |

Merge a small, tested feature daily. Do not begin Phase 3 execution work until its isolation approach is reviewed.

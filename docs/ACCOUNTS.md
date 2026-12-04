# Accounts and saved progress

Use the header's **Sign in / Sign up** button. Sign up with your name, email and a password of 10–128 characters; confirm the password. Successful registration signs you in. Sign out from the header. Guest learning is still available.

With `DATABASE_URL` empty, the local SQLite database is created automatically at `backend/data/accounts.sqlite3` and ignored by Git. With a private PostgreSQL URL configured, accounts, sessions, drafts, XP and execution quotas use PostgreSQL instead. Neon setup and isolated database tests are documented in [NEON.md](NEON.md). An unavailable configured PostgreSQL database returns a safe error; it never silently switches to SQLite. Changing storage does not copy, reset or merge existing accounts.

Account lesson progress loads again when you sign in, including from another browser connected to the same server. Guest progress remains in browser localStorage and is never silently imported into an account. Keep using the same browser address for the session (localhost and 127.0.0.1 are distinct cookie hosts).

Passwords use individual random salts and scrypt (N=32768, r=8, p=3). The database contains password hashes and session-token hashes, never raw passwords or raw tokens. Random server-side sessions last seven days; sign-out revokes the current session. Cookies are HTTP-only and SameSite=Strict. State-changing account requests require a trusted Origin. A process-local limit permits 20 signup/signin attempts per client IP per five minutes. Validation responses avoid echoing password input.

For local HTTP development, Secure cookies are off. Before HTTPS deployment set `COOKIE_SECURE=1` and `APP_ORIGIN` to the exact site origin, configure a same-origin `/api` reverse proxy, review CORS origins, and provide persistent database storage. The attempt limiter is for a single-process prototype; production needs shared rate limiting and deployment review. SQLite data needs backups if the project becomes more than a demo.

Email ownership verification, password-reset email, OAuth, MFA and administrator roles are not implemented. Account quiz submissions are now checked against correct answer indices and prerequisite unlocks on the server; reading remains self-marked and this is educational progress, not secure examination scoring. XP/levels/badges derive from saved completion without duplicate awards. Existing started/completed lessons are preserved. Practice execution remains available in guest mode and stays separate from account/password storage; account data and secrets are never sent to student containers.

## Checks

Signed-in coding rewards, daily activity and public aliases use three additive tables in the same database. No reset is needed. Existing lesson XP is retained; account totals add first-solve coding XP. Leaderboard participation is automatic after a separate display-name step following signup (or next sign-in for accounts needing setup). Only the top three and the viewer's own rank are returned; the sign-in name/email is never automatically published. See docs/REWARDS_COMMUNITY.md for reward rules, privacy, identity checks, IST streak boundaries and weekly quests.

Per-challenge coding drafts now save to a separate account-scoped drafts table in the same database. Existing users/progress need no reset. Guest drafts remain separate browser data. See docs/COURSE_EXPANSION.md for autosave, retry, pending-edit recovery, last-write-wins limits and the ownership checks preventing stale requests from saving into a different account.

From backend: `.\.venv\Scripts\python.exe -m unittest discover -s tests -v` (install requirements-dev.txt first).

These tests use temporary SQLite even when private Neon settings exist. From the root, `backend/.venv/Scripts/python.exe scripts/test_postgres.py` runs the same contracts against a disposable local PostgreSQL Docker container with verified TLS; it cannot target Neon. Both suites check transaction rollback, concurrent progress merging and once-only XP.

From project root with Vite running: `python scripts/test_accounts_browser.py`. This starts an isolated API on port 8002 with a temporary SQLite database, runs real sign-up/sign-in/session/progress browser tests and removes the temporary test data. It refuses to reuse an occupied test port. It does not create test accounts in your real project database.

References: [Python password key derivation](https://docs.python.org/3/library/hashlib.html#key-derivation), [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

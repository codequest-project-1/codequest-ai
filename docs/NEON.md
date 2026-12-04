# Neon PostgreSQL setup

The FastAPI backend supports SQLite and PostgreSQL through `app/storage.py`. Keep the existing account authentication, Groq tutor and separate Docker runner. Neon stores account data; it does not execute learner Python.

## Private configuration

Install `backend/requirements.txt`. In `backend/.env`, set these values privately using the connection details from the intended Neon project and branch:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection string for application requests |
| `DATABASE_URL_UNPOOLED` | Direct connection string for additive schema setup, pointing to the same endpoint/database |
| `DATABASE_SCHEMA` | `codequest` |
| `APP_ENV` | `production` on Render; leave unset for local development |

The main API loads only `backend/.env`, without overriding variables supplied by the hosting service. A root `.env.local` produced by Neon tooling is not the API configuration. On Render, put the variables in the service's private Environment settings; they are not sent by a Git push. Restart the backend after changing its environment.

Do not publish connection strings, CLI authentication, `.neon` linkage or agent configuration. These files are ignored by Git. Never put database variables in `VITE_` variables or frontend code. The worker launcher strips database/Neon credentials from its environment; learner containers receive none of them.

## Storage behavior

- A nonempty `DATABASE_URL` selects PostgreSQL. An empty value keeps the existing local SQLite path (`ACCOUNTS_DB` or `backend/data/accounts.sqlite3`). A failed PostgreSQL connection returns a safe 503; there is no SQLite fallback.
- PostgreSQL connections verify TLS certificates and the server hostname. The driver uses the bundled trusted CA certificates and disables prepared statements for transaction-pooler compatibility.
- First access creates only the configured application schema and its missing tables. The optional direct URL performs that additive setup; normal transactions use the pooled URL. The two URLs must identify the same endpoint/database. Existing rows are not reset or copied.
- All queries bind data separately from SQL. Transactions serialize account mutations so concurrent progress merges, first-solve XP and quotas retain their existing behavior.
- Changing databases does not migrate local accounts, passwords, progress or sessions. Existing SQLite data stays on disk; moving it requires a separately planned private migration and backup.

From the repository root, check the configuration without displaying credentials or account records:

```powershell
backend/.venv/Scripts/python.exe scripts/check_database.py
```

The check connects, initializes the application schema if missing and validates table accessibility without reading account contents. It does not prove the website is deployed or the runner is available.

## Database regression tests

Install `backend/requirements-dev.txt`. The regular backend suite always uses temporary SQLite, regardless of a private Neon URL:

```powershell
cd backend
.venv/Scripts/python.exe -m unittest discover -s tests -v
```

To run the same suite against disposable local PostgreSQL, start Docker and run from the root:

```powershell
backend/.venv/Scripts/python.exe scripts/test_postgres.py
```

This requires Docker and OpenSSL (included with Git for Windows). It creates a temporary verified TLS certificate, random credentials and isolated schemas in a loopback-only `codequest_test` container, then removes that container. It never targets the hosted Neon database. Optional live Groq/runner checks remain opt-in.

Project-local Neon agent tooling uses OAuth with the intended project pinned. Restart Codex to load newly added MCP configuration and complete the agent's sign-in when prompted. CLI keyring login is separate from MCP OAuth login.

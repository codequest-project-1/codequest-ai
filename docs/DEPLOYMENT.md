# Deploying CodeQuest AI

The split-host route uses Vercel for the frontend, Render for FastAPI and Neon for PostgreSQL. Private database configuration and validation are described in [NEON.md](NEON.md). `frontend/vercel.json` forwards `/api/*` to the selected Render API, disables API caching and supplies the SPA fallback. The separate Docker/gVisor execution host still requires deployment and verification; publishing the frontend/API does not establish working Run, Check or Trace.

User decision (2026-12-01): **free hosting only**. Do not upgrade an account, purchase a domain or substitute paid resources covered only by temporary trial credits.

The Compose instructions below describe the alternative two-VM layout; they do not provision a Render service or Vercel project. On Render use `APP_ENV=production`, set private database variables through its Environment settings and restart/redeploy the service. Do not upload an `.env` file to Git.

## Vercel and Render configuration

On Vercel select the free Hobby plan, Vite framework and `frontend` root directory, with `npm ci`, `npm run build` and output `dist`. Deploy the production `main` branch; changes to `frontend/vercel.json` require a new deployment. The external API rewrite must precede the SPA fallback. No database, Groq or runner credentials belong in frontend environment variables.

On Render use a Free Python web service in Singapore, with the repository root directory left blank. Shared course files are outside `backend`, so choosing that subdirectory as the service root breaks course loading. Build with `pip install -r backend/requirements.txt` and start with `python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT --workers 1`. Set the health path to `/api/health` and `PYTHON_VERSION=3.13.7` (the current local Python version).

Set `APP_ENV=production`, `COOKIE_SECURE=1` and `APP_ORIGIN` to the exact stable Vercel HTTPS origin, without a trailing slash. Configure the private pooled/direct Neon URLs, `DATABASE_SCHEMA=codequest` and Groq settings through Render's Environment settings. When changing the frontend domain, update `APP_ORIGIN` and redeploy the backend. Keep only one API process while account/AI rate limits are process-local.

Check `/api/health` on both hosts; the Vercel URL must return API JSON rather than `index.html`. Check origin enforcement, sign-in cookies, saved progress and leaderboard through the stable Vercel origin. API replies must not be cached. A healthy API process does not validate account persistence or runner availability. Existing local SQLite accounts are not automatically migrated into Neon.

Only configure `RUNNER_URL` and the matching private `RUNNER_TOKEN` after a separate eligible host has verified Docker/gVisor isolation. Until then execution fails closed; written teaching, accounts and configured AI tutoring can still work. Free Render services can sleep, so allow startup time when checking the API.

## Separate HTTPS runner for Render

The private-network worker profile alone cannot connect Render to a VM on another provider. Use the optional HTTPS overlay on a dedicated eligible Linux host with verified Docker and gVisor. It adds a Caddy TLS proxy, limits request bodies to 128 KB and forwards only `/health` and `/run`; both routes still require the existing worker token. The underlying HTTP worker is forced to loopback. No host database, Groq key or learner-container restrictions change.

Prerequisites: server access, a free eligible VM allocation, Docker Compose 2.24.4+ (for `!override`), installed `runsc`, and an existing/free DNS hostname resolving to the runner host. Provider availability and free capacity must be checked in the actual account before provisioning. Do not buy a domain or use temporary paid credits. Do not point the runner hostname at the Vercel or Render web service.

After verifying the host and its firewall, clone this repo there, build `codequest-python:phase5` from `execution-service/Dockerfile`, then prepare the existing secret and new hostname configuration:

```bash
python3 deploy/init_secrets.py
cp deploy/worker.https.env.example deploy/worker.https.env
```

Edit `RUNNER_HOSTNAME` to the actual DNS hostname. Allow inbound TCP 80/443 for certificate issuance and HTTPS, and restrict SSH to administrators. Do not open TCP 8001 or the Docker daemon publicly. Start from the repository root:

```bash
docker compose --env-file deploy/worker.https.env -f deploy/compose.worker.yml -f deploy/compose.worker.https.yml up -d --build
```

Caddy needs a valid hostname and working DNS/network access to obtain its public TLS certificate. Preserve its named certificate volumes on updates. Before connecting Render, verify an authenticated HTTPS health request and real code/isolation/cleanup tests on this exact gVisor host, and verify that unauthenticated requests cannot execute code. A local configuration check is not evidence that this remote runtime works.

Privately transfer only the generated `deploy/secrets/runner_token` value into the existing Render service's `RUNNER_TOKEN` environment variable, and set `RUNNER_URL=https://<actual-runner-hostname>:443`. The explicit port is required by the current API validator. Redeploy Render and verify signed-in Run, Check and Trace through the Vercel site. Never paste the token into chat, Git, browser/frontend variables or terminal logs. This profile is preparation only until a real host is configured and verified.

## Alternative VM hosting candidate

Oracle Cloud Always Free currently allows two Ampere A1 VMs sharing a total of 2 OCPUs / 12 GB RAM and 200 GB of combined boot/block storage. A candidate allocation is one 1-OCPU / 6-GB web VM and one 1-OCPU / 6-GB runner VM, each with a 50-GB boot volume. Check existing tenancy usage and the actual Always Free eligibility before provisioning; these are aggregate account limits. Availability is not guaranteed, and idle instances can be reclaimed. See [Oracle's current resource limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

Oracle signup requires card verification and can place a temporary bank authorization hold. The user must complete identity, card and account setup privately; never collect those details in chat or project files. See [Oracle's signup FAQ](https://www.oracle.com/cloud/free/faq/). Account readiness remains pending; no cloud resources have been created. If card verification is unsuitable or free capacity is unavailable, revisit hosting options without weakening the execution boundary or silently deploying a frontend with broken coding features.

Runtime: Python 3.13 in the images; local development requires Python 3.11+. FastAPI 0.165.0, Starlette 1.10.0 and Uvicorn 0.54.0 are pinned in both services. This replaces the old Starlette 0.41.3 stack, including its [known file-response range denial-of-service issue](https://github.com/Kludex/starlette/security/advisories/GHSA-7f5h-v6xp-fcq8). Version updates and the checks below do not constitute a full security audit.

## Layout

- Web VM: Caddy handles HTTPS and forwards to the non-root API container. That container serves the built React frontend and `/api` at the same origin. Only ports 80/443 are public. Accounts use the persistent `codequest-web_accounts` volume.
- Dedicated runner VM: the private worker controls Docker on this VM only. It has no Groq key or account database. Learner submissions use the existing restrictions plus the gVisor `runsc` runtime. The worker has no host-execution or ordinary-runtime fallback in production.
- Connect the two VMs through a private cloud network or private VPN. Allow TCP 8001 only from the web VM's private address. Never expose the Docker daemon or runner port publicly. SSH access should be limited to the administrators' source addresses.

Use separate Linux VMs with Docker Engine/Compose; start with Ubuntu 24.04 LTS and at least 1 CPU / 2 GB RAM per VM. Build performance and provider availability vary. The website also needs a hostname whose DNS points to the web VM. A private runner on another provider needs a private VPN or authenticated HTTPS, not public plain HTTP.

The worker's Docker socket is a privileged administration capability on its dedicated VM. It is mounted only into the trusted worker container, never the API, frontend or learner containers. This setup is for a small supervised educational deployment; it is not a certification of a hostile multi-tenant sandbox.

## Prepare the hosts

1. Install Docker Engine and the Compose plugin using the [official Ubuntu instructions](https://docs.docker.com/engine/install/ubuntu/).
2. On the runner VM, install gVisor using its [official installation guide](https://gvisor.dev/docs/user_guide/install/), then register the runtime as described in the [Docker guide](https://gvisor.dev/docs/user_guide/quick_start/docker/). Verify it is running, not merely listed.
3. Clone `https://github.com/codequest-project-1/codequest-ai.git` on both VMs. Keep the repo and private configuration owned by the deployment administrator.
4. Build the learner image on the runner VM:

```bash
docker build -t codequest-python:phase5 ./execution-service
```

Do not lower the execution limits to work around a slow or unsupported host. Fix the host/runtime setup and rerun the integration checks instead.

## Configure secrets and addresses

On the web VM:

```bash
cp deploy/web.env.example deploy/web.env
python3 deploy/init_secrets.py --set-groq
```

Edit `deploy/web.env` to set `SITE_ADDRESS` to the real hostname and `RUNNER_URL` to the runner's private address including port 8001. Enter the Groq key only in the hidden terminal prompt; leaving it empty keeps written teaching available. The generated runner token is not printed or overwritten on repeat setup. Secret files live under an ignored directory with private host-directory permissions and are mounted only into the services that need them.

On the runner VM:

```bash
cp deploy/worker.env.example deploy/worker.env
python3 deploy/init_secrets.py
```

Set `RUNNER_BIND_IP` to that VM's private network address. Securely copy **only** the web VM's `deploy/secrets/runner_token` to the runner VM's corresponding file, so both use the same token. Do not copy the Groq key, local database, sessions or reports to the runner. Keep `deploy/secrets` mode 700 and its files readable by the selected service containers. Production secret files must never enter Git, a Docker build context, terminal output or a public issue.

## Start and verify

On the runner VM:

```bash
docker compose --env-file deploy/worker.env -f deploy/compose.worker.yml up -d --build
docker compose --env-file deploy/worker.env -f deploy/compose.worker.yml ps
```

After the runner is healthy and the private firewall is in place, start the web VM:

```bash
docker compose --env-file deploy/web.env -f deploy/compose.web.yml up -d --build
docker compose --env-file deploy/web.env -f deploy/compose.web.yml ps
```

Caddy obtains/renews certificates when the hostname resolves to the server and ports 80/443 are reachable. The API and its database are not published as separate host ports. Do not run Vite's development server or `uvicorn --reload` online.

Before announcing the URL, verify valid HTTPS, signup/signin/signout, display-name setup, saved progress/drafts after container restart, one normal run, three-case checking, while trace playback and a Python-error explanation. Run the real worker isolation/resource/cleanup tests against the **same gVisor runtime** using a fresh test environment. A local Windows/runc test does not establish the deployed runtime's behavior. Use synthetic test accounts and record actual results in local memory.

## Online behavior and limits

- `APP_ENV=production` requires signed-in accounts for Run, Check, Trace and AI. Guest lessons, quizzes, authored hints and references remain available; local development keeps existing guest execution behavior.
- Only the exact configured HTTPS origin may make authenticated writes. Cookies are Secure, HTTP-only and SameSite=Strict. The provided proxy replaces client IP forwarding headers; the API is reachable only through this proxy.
- Request bodies are capped at 128 KiB before JSON parsing. Existing 12,000-character source and Docker CPU/memory/time/output limits remain intact.
- Execution requests are counted durably in the configured account database (SQLite or PostgreSQL): 12/minute and 200/UTC day per account, 30/minute per client IP, 60/minute and 1,000/UTC day for the instance. Rejected or unavailable-worker attempts can consume a slot. These technical quota days are separate from IST learning streaks. `Retry-After` indicates the remaining cooldown.
- Run/Check/Trace share quotas. Run does not award XP. AI retains its existing 6/minute/client and 100/day provider-attempt limit and requires an online session; its counters are process-local. Keep one API process until shared account/AI throttles are implemented.
- Startup requires a private token, exact HTTPS site origin, secure cookies and the configured sandbox runtime. Missing Docker/image/runtime or failed cleanup fails closed. No learner code runs in FastAPI, the worker's Python process or the host shell.

## Data and updates

The deployed site starts with a **new database**. Existing local account data remains untouched and is not uploaded automatically. Migrate it only under a separate explicit decision, through a private transfer with backups; never through Git.

For SQLite, back up using its online backup API or while the API is stopped, encrypt the backup and test restoration. The named database volume survives container replacement. Never use `docker compose down -v` on the live site: that removes its persisted data. For Neon, accounts live in the configured remote database rather than that volume; arrange private backups/restoration for the selected account and plan. Back up Caddy's certificate volume as operational state too; it is not source material.

For updates, record the current commit, back up the database, pull the reviewed commit and rerun the appropriate Compose `up -d --build`. Preserve both ignored env files and secret files. Verify the live checks again. Roll back source to the recorded commit only after checking database-schema compatibility; do not reset a live database to undo a code change.

Provider charges, free-tier limits and resource availability must be checked in the selected account before provisioning. No paid resources are authorized merely by these configuration files.

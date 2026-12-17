# Yadakimoon — Operational Deployment Guide

This document explains the root cause of the 502 errors, the correct way to run
the backend under PM2, and safe backup/deploy steps for the VPS at
`/var/www/yadakimoon`. It is written for operators who keep the production
server healthy.

## 1. Root cause of HTTP 502 (concise)

`server/index.mjs` is a native ES module that statically imports these sibling
modules:

- `server/database.mjs`
- `server/networkPolicy.mjs`
- `server/searchProvider.mjs`
- `server/geminiDiagnostics.mjs`
- `server/searchQuery.mjs`

None of them are bundled into `index.mjs`. When the VPS directory
`/var/www/yadakimoon/server/` is missing any of these files, Node.js fails at
startup with `ERR_MODULE_NOT_FOUND`, the process exits immediately, nothing
listens on port 3001, and nginx returns **502 Bad Gateway** (connection
refused to `127.0.0.1:3001`). A high PM2 restart count is the usual symptom.

The module files **exist and are committed in Git**. The root cause was a
deploy/copy that did not include the whole `server/` directory (e.g. an
rsync `--exclude` list that skipped `*.mjs`, or copying only the repo root with
`server/index.mjs`). Recovery is therefore a **redeploy of the full repository**
(see section 5), not new code.

A secondary failure mode was also fixed: if startup ` MySQL is unreachable, the
previous `index.mjs` re-threw the top-level connection error, which crashed the
process. The server now boots in **degraded mode**, still listens on 3001, and
`/api/health` returns `503`/`degraded: true` until MySQL returns.

## 2. Files that must exist on the server

The following files must all be present under `/var/www/yadakimoon/server/`:

```
index.mjs
database.mjs
networkPolicy.mjs
searchProvider.mjs
geminiDiagnostics.mjs
searchQuery.mjs
database.test.mjs
networkPolicy.test.mjs
searchProvider.test.mjs
searchQuery.test.mjs
geminiDiagnostics.test.mjs
project.test.mjs
startup.integration.test.mjs
database.integration.test.mjs
api.integration.test.mjs
```

The five non-test module files are required at runtime. The others are for
`npm test`. If any are missing, **re-copy the full repository** — do not
hand-copy individual files.

## 3. Required runtime environment (`.env` on the server)

`server/index.mjs` reads `.env` from the repo root via `dotenv`. Set these on
the VPS (never commit `.env`):

```bash
PORT=3001
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=yadakimoon
DB_PASSWORD=<real-password>
DB_NAME=yadakimoon

# MySQL authentication — choose ONE secure path. `allowPublicKeyRetrieval`
# is never enabled. Example used by this VPS:
DB_SSL=false
DB_SERVER_PUBLIC_KEY_PATH=/var/lib/mysql/public_key.pem

# TLS alternative (use instead of the above if you run TLS):
# DB_SSL=true
# DB_SSL_CA=/path/to/ca.pem
# DB_SSL_SERVERNAME=mysql.internal.example

DB_CONNECTION_LIMIT=10
DB_QUEUE_LIMIT=0
DB_CONNECT_TIMEOUT_MS=10000

SESSION_SECRET=<long-random-secret>
GEMINI_API_KEY=<optional>
GEMINI_MODEL=            # optional; the server auto-selects a real generateContent model
APP_URL=https://your-domain.example
```

Notes:

- `DB_SERVER_PUBLIC_KEY_PATH` must point to an **RSA public** key in PEM form.
  The twin key is rejected; a private key is rejected; a non-RSA public key is
  rejected. The app never enables `allowPublicKeyRetrieval`.
- If TLS is used (`DB_SSL=true`) with an IP/`localhost` host, `DB_SSL_CA` must
  name a trusted CA (enforced in `validateDatabaseConfig`).
- `GEMINI_MODEL` is not hard-coded: the server lists the models actually
  available to the key and picks one that supports `generateContent`. If the
  key is invalid (403), quota is exhausted (429), or the network fails, the
  backend and login do not crash — they return a classified, human-readable
  error.

## 4. PM2 (correct working directory)

The backend must run with its working directory set to the repository root.
Run PM2 so that `cwd` is `/var/www/yadakimoon`:

```bash
cd /var/www/yadakimoon

pm2 start server/index.mjs \
  --name yadakimoon-api \
  --cwd /var/www/yadakimoon \
  --node-args="--max-old-space-size=512" \
  --time \
  --max-memory-restart 800M

pm2 save
pm2 startup systemd     # run once as the same user, then follow PM2's output
```

Key points:

- **Always use the repo root as the working directory.** `index.mjs` resolves
  `dist/` and `.env` relative to `../` from `server/`. Do **not** start it from
  `/root` or from a bare `node /var/www/yadakimoon/server/index.mjs` without a
  `cwd`.
- The process should be run by a user that can read the repo and write to
  `UPLOAD_DIR` (default `/var/www/yadakimoon/uploads`). On the VPS this is
  typically `www-data` or the deploying user. If needed, set
  `UPLOAD_DIR=/var/www/yadakimoon/uploads` and create/chown it:
  ```bash
  mkdir -p /var/www/yadakimoon/uploads
  chown -R "$(id -un):$(id -gn)" /var/www/yadakimoon/uploads
  ```
- Verify it is up and healthy:
  ```bash
  pm2 list
  curl -i http://127.0.0.1:3001/api/health
  ```
  A healthy response is `200` with `"database":"ok"` and `"degraded":false`.
  If MySQL is down, the server still runs and returns `503` with
  `"database":"unavailable"` — this is the expected degraded state, not a
  crash.
- Node.js 22 is supported. Confirm: `node --version` → `v22.x`.

## اصلاح مسیر کاری PM2 (cwd) — Fixing the PM2 working directory (cwd)

PM2 stores the working directory (`cwd`) when a process is first created. The
command `pm2 restart <app>` **reuses the original cwd**; it does not reset it.
If the app was originally started from another directory (e.g. `/root`), every
later restart keeps running from `/root`, so the relative lookups for `dist/`
and `.env` run against the wrong folder even though the process appears
"online" in `pm2 list`.

To correct the working directory you must remove the old process definition and
re-create it with the correct `cwd`. This operation only changes the PM2
process definition — it does **not** delete application files, the database,
`uploads/`, or `.env`.

```bash
cd /var/www/yadakimoon

# 0. Confirm the current (wrong) working directory.
pm2 describe yadakimoon-api | grep -i cwd
#    Currently shows cwd = /root (the stale value from the original start).

# 1. Delete the old process definition (data and code are untouched).
pm2 delete yadakimoon-api

# 2. Create the process fresh with the correct working directory, the correct
#    process name, the memory limit and the runtime settings.
pm2 start server/index.mjs \
  --name yadakimoon-api \
  --cwd /var/www/yadakimoon \
  --node-args="--max-old-space-size=512" \
  --time \
  --max-memory-restart 800M
pm2 save

# 3. Verify the working directory is now correct.
pm2 describe yadakimoon-api | grep -i cwd
#    Now shows cwd = /var/www/yadakimoon
```

Note: `pm2 delete` removes only the PM2 process entry. It does not modify
`/var/www/yadakimoon` on disk, does not run any SQL, and does not read or
change `.env`. Only the manager's process definition changes.

## 5. Backup and deploy procedure

### Backup (run from the VPS)

```bash
# 1. MySQL dump (credentials from .env/root only)
mysqldump -h 127.0.0.1 -u yadakimoon -p yadakimoon \
  > /var/backups/yadakimoon-$(date +%F-%H%M).sql

# 2. Uploads (never deploy over these)
rsync -a /var/www/yadakimoon/uploads/ /var/backups/yadakimoon-uploads/

# 3. Current code (optional safety copy)
rsync -a --exclude node_modules --exclude .git --exclude .env \
  /var/www/yadakimoon/ /var/backups/yadakimoon-code-$(date +%F-%H%M)/

# 4. Environment file (keep it safe; it is NOT in Git)
cp /var/www/yadakimoon/.env /var/backups/yadakimoon-env-$(date +%F-%H%M).bak
```

### Deploy a new release

```bash
cd /var/www/yadakimoon

# 0. First make sure the PM2 process uses the correct working directory
#    (see "Fixing the PM2 working directory" above). If `pm2 describe
#    yadakimoon-api` still shows cwd = /root, delete and re-create the process
#    before continuing.

# 1. Ship the full repository, INCLUDING every server/*.mjs module (they are
#    required at runtime and are never excluded). The excludes protect the live
#    server's own data and configuration: real .env, .wrangler/, uploads/,
#    .git/ and node_modules/ are neither overwritten nor deleted.
sudo rsync -a --delete \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.env' \
  --exclude '.wrangler' \
  --exclude 'uploads' \
  --exclude 'dist' \
  --exclude 'build' \
  /path/to/your/git/checkout/ ./    # note trailing slash

# Verify the required modules arrived (all must list):
ls -1 server/index.mjs server/database.mjs server/networkPolicy.mjs \
     server/searchProvider.mjs server/geminiDiagnostics.mjs server/searchQuery.mjs

# 2. Install the exact locked dependencies (use npm ci, never npm install here)
npm ci

# 3. Build the frontend (produces dist/)
npm run build

# 4. Run the test suite
npm test

# 5. Restart the correct PM2 process with the correct name
pm2 restart yadakimoon-api --update-env
pm2 save

# 6. Verify health on three levels ("online" in PM2 is NOT enough).
pm2 list                                   # level 1: process reports online
sleep 2
curl -i http://127.0.0.1:3001/api/health   # level 2: HTTP answers on port 3001
# level 3: response body must show "database":"ok" and "degraded":false
```

Rollback: restore the code and `uploads` backups above, re-run
`npm ci && npm run build`, fix `cwd` if the process was ever started from
`/root`, then `pm2 restart yadakimoon-api`.

## 6. Health and monitoring

A process being "online" in PM2 only means the OS process is alive. It does
**not** mean the API is healthy. Verify health in three ordered steps:

1. **Process/port level** — confirm something is listening on port 3001:
   ```bash
   pm2 list
   ss -ltnp | grep ':3001' || netstat -ltnp | grep ':3001'
   ```
2. **HTTP endpoint level** — call the health endpoint and check the HTTP
   status:
   ```bash
   curl -i http://127.0.0.1:3001/api/health
   ```
   - Healthy: HTTP 200 with `{ ok:true, database:"ok", degraded:false, ... }`.
   - Degraded (MySQL unreachable): HTTP 503 with `{ ok:false,
     database:"unavailable", degraded:true, error:"..." }` — the process stays
     alive, but that is an alert condition.
3. **Database level** — the endpoint is backed by a real `SELECT 1` on MySQL,
   so a `200`/`"database":"ok"` already confirms the live DB connection. Do
   not rely on "online" alone; require step 2 to return the expected JSON.

Monitoring: point a PM2/nagios check at the `/api/health` endpoint. Treat a
`503`/`degraded` as an alert, not as a process failure — do not auto-restart
just because the DB is briefly unavailable (the server is designed to keep
serving and report degraded until MySQL returns).

## 7. Security checklist

- `.env`, uploads, and `.wrangler/` are gitignored and must not be committed or
  deployed over.
- `allowPublicKeyRetrieval` is never set; only a pinned RSA public key or TLS
  is used.
- No database password is ever placed in code, Git, or the APK. Passwords live
  only in the server-side `.env`.
- The `/api/health`, error logs, and API responses redact secrets (tokens,
  passwords, long bearer strings).

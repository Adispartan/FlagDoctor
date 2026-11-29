# Deploy the backend on Render

One Render **web service** runs the Node API and also serves the built dashboard, so everything is a single origin (no CORS; session and CSRF cookies keep working). Unlike the Cloudflare Worker, this host has a filesystem and git, so **"Run scan on server"** works for local and GitHub/GitLab codebases.

Database: keep using your Neon Postgres (`DATABASE_URL`). Render's free Postgres expires after 30 days; Neon does not.

## 1. Push the repository to GitHub

Render deploys from a Git repository. Commit and push this project (`render.yaml` is in the root).

## 2. Create the service

**Option A: Blueprint (recommended).** Render dashboard → **New → Blueprint** → pick the repository. Render reads `render.yaml` and creates the `flagdoctor` service. It asks for the values marked `sync: false`.

**Option B: manually.** New → **Web Service** → the repository, then:

| Field         | Value                                                         |
| ------------- | ------------------------------------------------------------- |
| Runtime       | Node                                                          |
| Build command | `npm ci && npm run build && npm run web:build`                |
| Start command | `npm run api:migrate && node packages/api/dist/index.js`      |
| Health check  | `/api/v1/health`                                              |
| Plan          | Free                                                          |

## 3. Environment variables

| Variable                                                 | Value                                                                           |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `NODE_VERSION`                                           | `22.12.0` (or newer)                                                            |
| `DATABASE_URL`                                           | Neon connection string (secret)                                                 |
| `SESSION_SECRET`                                         | 32+ random characters (the blueprint generates one)                             |
| `CREDENTIAL_ENCRYPTION_KEY`                              | 64 hex chars (`openssl rand -hex 32`). Keep identical to your existing rows.    |
| `WEB_ORIGIN`, `API_PUBLIC_URL`                           | Your Render URL, e.g. `https://flagdoctor.onrender.com` (same value for both)   |
| `FLAGDOCTOR_STATIC_DIR`                                  | `packages/web/site-dist` (serves the dashboard from the same service)           |
| `FLAGDOCTOR_CLONE_DIR`                                   | `/tmp/flagdoctor-clones` (where server scans clone repositories)                |
| `GROQ_API_KEY`                                           | Optional, for AI analysis                                                       |
| `GITHUB_CLIENT_ID/SECRET`, `GITLAB_CLIENT_ID/SECRET`     | Optional OAuth sign-in and repository access                                    |

You do not set `PORT`: Render provides it and the API listens on `0.0.0.0:$PORT` automatically.

The Render URL is only known after the service is created. Create it, copy the URL (`https://<name>.onrender.com`), set `WEB_ORIGIN` and `API_PUBLIC_URL`, and let it redeploy.

## 4. OAuth callbacks

Add these redirect URLs to your OAuth apps, using your Render URL:

- GitHub: `https://<name>.onrender.com/api/v1/oauth/github/callback`
- GitLab: `https://<name>.onrender.com/api/v1/oauth/gitlab/callback`

(If your existing apps use a different callback path, copy the pattern from `docs/DEPLOY_CLOUDFLARE.md`.)

## 5. Point the CLI at it

```bash
flagdoctor login --api-url https://<name>.onrender.com
```

## 6. Storage cleanup (disk 90% full)

Server scans clone repositories into `FLAGDOCTOR_CLONE_DIR` and delete each clone right after the scan. A crash or restart mid-scan can leave a clone behind, and Render's free disk is small, so the API ships a cleanup:

- It runs **inside the server every 10 minutes** (`FLAGDOCTOR_CLEANUP_INTERVAL_MINUTES`, `0` disables).
- When the disk is **90% full or more**, it deletes the **oldest** `flagdoctor-scan-*` clone directories first, until usage is below **80%**.
- It never touches anything that does not start with `flagdoctor-scan-`, and never a clone modified in the last 10 minutes (a scan may be running).

Tuning (all optional): `FLAGDOCTOR_CLEANUP_THRESHOLD` (default `0.9`), `FLAGDOCTOR_CLEANUP_TARGET` (default `0.8`), `FLAGDOCTOR_CLEANUP_MIN_AGE_MINUTES` (default `10`).

Run it by hand (Render → service → **Shell**, or locally):

```bash
node packages/api/dist/cleanup.js --dry-run   # show what would be deleted
node packages/api/dist/cleanup.js             # delete
```

You can also schedule it as a separate Render **Cron Job** (same repo and build command, command `node packages/api/dist/cleanup.js`), but a cron job has its own disk, so the in-server schedule is what protects the web service.

## 7. Free plan notes

- The service sleeps after about 15 minutes without traffic; the first request afterwards takes roughly a minute. Hit `/api/v1/health` from an uptime monitor if that matters.
- The filesystem is ephemeral: nothing important may live on disk. Everything durable is in Postgres.
- Deploy changes by pushing to the connected branch.

## Troubleshooting

- **Sign-in loops or "CSRF" errors:** `WEB_ORIGIN` must equal the exact Render URL (https, no trailing slash).
- **Build fails on Node version:** set `NODE_VERSION` to `22.12.0` or newer.
- **Server scan: "Remote clone failed":** connect GitHub/GitLab in Repositories first; check the Render logs (tokens are redacted).

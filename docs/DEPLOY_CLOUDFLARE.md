# Deploying FlagDoctor on Cloudflare (free plan)

One Worker named `flagdoctor` serves everything on a single hostname:

- `/api/*` → the API (`packages/api/src/worker.ts`, Hono, Neon Postgres)
- everything else → the web app (`packages/web/site-dist`, SPA fallback)

Same origin means no CORS and the session cookies keep working. Server-side scans of local
folders or git clones are Node-only and are disabled on the Worker (`serverScans: false`); the
CLI does the scanning and uploads reports.

## 0. One-time prerequisites

- A Cloudflare account and a Neon Postgres database (free).
- Node >= 22.12 and `npm install` run at the repo root (wrangler is a dev dependency).

```bash
npx wrangler login          # opens the browser; interactive
npx wrangler whoami
```

## 1. Create the database schema on Neon

```bash
# PowerShell:  $env:DATABASE_URL_UNPOOLED = "postgresql://…"  (bash: export …)
npm run build
npm run api:migrate
```

## 2. First deploy (gets you the URL)

```bash
npm run cf:deploy           # builds, then `wrangler deploy`
```

Wrangler prints `https://flagdoctor.<your-subdomain>.workers.dev`. Call it `$URL`.

## 3. Set the URL and secrets

Edit `wrangler.jsonc` → `vars.WEB_ORIGIN` and `vars.API_PUBLIC_URL` to `$URL`, then:

```bash
npx wrangler secret put DATABASE_URL            # Neon *pooled* connection string
npx wrangler secret put SESSION_SECRET          # 32+ random chars
npx wrangler secret put CREDENTIAL_ENCRYPTION_KEY   # 64 hex chars (openssl rand -hex 32)
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put GITLAB_CLIENT_ID
npx wrangler secret put GITLAB_CLIENT_SECRET
npx wrangler secret put GROQ_API_KEY            # optional, enables AI analysis
npm run cf:deploy
```

Keep `CREDENTIAL_ENCRYPTION_KEY` identical to the value used when existing rows were written,
otherwise stored OAuth tokens and Flagsmith tokens cannot be decrypted.

## 4. OAuth callbacks

- GitHub → Settings → Developer settings → OAuth Apps → Authorization callback URL:
  `$URL/api/v1/oauth/github/callback`
- GitLab → Applications → Redirect URI: `$URL/api/v1/oauth/gitlab/callback`


## 5. CLI (already on npm)

The CLI is published as [`flagdoctor`](https://www.npmjs.com/package/flagdoctor). Users run:

```bash
npm install -g flagdoctor
flagdoctor login --api-url $URL
```

The dashboard shows these commands (it fills in its own URL). To publish a new version:
`npm run build:cli-package`, then `cd dist-npm/flagdoctor && npm version <x.y.z> --no-git-tag-version && npm publish`
(or set `FLAGDOCTOR_VERSION` before building). The npm page shows `packages/cli/README.md`.

## Operational notes

- **CPU limit:** the free plan allows 10 ms CPU per request. Password sign-in uses PBKDF2
  (100,000 iterations, the Workers maximum) and may exceed this (error 1102). If it does, sign in
  with GitHub/GitLab only, or move to the Workers Paid plan ($5/month, 30 s CPU). Measure with
  `npx wrangler tail`.
- Accounts created before the port have argon2 hashes; they cannot be verified on the Worker.
  Reset those passwords (or sign in once via the Node API, which still verifies them).
- Local development is unchanged: `npm run api:dev` (Node) and `npm run web:dev`. To try the
  Worker locally: `npm run cf:dev` with a `.dev.vars` file (git-ignored).

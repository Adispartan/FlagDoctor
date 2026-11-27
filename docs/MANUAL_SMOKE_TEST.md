# Manual smoke test (optional, real Flagsmith account)

Automated tests are offline and never require credentials. This optional guide lets a developer verify Phase 1 against their own Flagsmith account. Never paste tokens into source files, chat, fixtures or documentation.

## Prerequisites

- A Flagsmith project with at least two environments (for example `Development` and `Production`).
- An Organisation API token with read access. Create it in **Organisation Settings → API Access → Create API Key**.
- Node.js 22.12+ and npm 10+ installed locally.

## Steps

1. Build the workspace:

   ```bash
   npm install
   npm run build
   ```

2. In a temporary directory outside this repository, create a starter config:

   ```bash
   node <repo>/packages/cli/dist/index.js init
   ```

   Confirm the generated `flagdoctor.yaml` contains no token. It should contain `baseUrl`, `project`, and an `environments` mapping such as `development: Development` and `production: Production`.

3. Export the secret in your shell only (never commit it):

   ```bash
   export FLAGSMITH_TOKEN=<your-organisation-api-token>
   ```

   On Windows PowerShell: `$env:FLAGSMITH_TOKEN = "<your-organisation-api-token>"`.

4. Edit only the safe fields in `flagdoctor.yaml`: set `project` to your project id/name and map each alias to the exact Flagsmith environment name or client-side key. The alias is never inferred from a branch name.

5. Run the supported commands from the target repository:

   ```bash
   node <repo>/packages/cli/dist/index.js scan --env development
   node <repo>/packages/cli/dist/index.js scan --env production
   node <repo>/packages/cli/dist/index.js scan --env production --format json
   ```

   Expect exit code `0` for a completed scan with only info/warning findings, `1` for confirmed errors (FD001/FD002) in a completed scan, and `2` for configuration, credential or API failures. A scan with source parse/read errors is reported as `status: "partial"` and also returns `2`; check the diagnostics section before trusting its findings.

6. To verify FD001/FD002 intentionally, reference a flag name that does not exist and one that is archived in the selected environment. To verify disabled flags are not errors, disable a referenced flag and confirm no error-severity finding is produced for it.

7. Clean up: remove the temporary config and unset `FLAGSMITH_TOKEN` from your shell.

If a scan fails with authentication or not-found errors, confirm the token has organisation read access and that the configured project/environment mapping matches the Flagsmith dashboard. Failed fetches never produce missing-flag findings.

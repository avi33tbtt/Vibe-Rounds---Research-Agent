# VibeRounds Research Intelligence Engine

**Prototype. Synthetic data only. Not for clinical use. Nothing here is clinically reviewed.**

Takes a research question through a protocol, a feasibility check, approval, deterministic analysis and a
dossier. Models word and choose; code computes every number. Plan: [PLAN.md](PLAN.md). Progress: [TRACKER.md](TRACKER.md).

## Run it
Needs Node 22 or newer and PostgreSQL.

```sh
npm ci
export DATABASE_URL=postgres://user:password@127.0.0.1:5432/research
export ADMIN_USERNAME=admin ADMIN_PASSWORD='choose-a-long-password'   # first start only
npm start                                                             # http://localhost:3000
```

Then, as admin: open **Capabilities** to check and approve the analytics, and **Data** to make a synthetic batch.
Other users: **Users and database**, or `VRR_PASSWORD=... node scripts/create-user.js <name> <researcher|reviewer>`.

## Tests
`npm run lint` and `npm test`. Tests create and drop their own databases: set `TEST_DATABASE_URL` to a user
that may `CREATE DATABASE`. No test calls a live model or literature service.

## Screens
`npm start` builds the screens and serves them with the API. For development: `npm start` in one terminal and `npx vite apps/web` in another.

## Model (optional, off by default)
Set `APP_SECRET` (16 characters or more) in the server environment before saving a model key; the key is stored encrypted with it.

## Auto mode
Switch a study to **Auto**, pick a dataset and start. From an approved protocol it runs the plan, reviews the
statistics and evidence, lists further questions and writes the dossier. It never approves: if the latest
version is not approved it waits. **Pause** holds before the next stage, **Stop** also cancels an open run,
**Take over** hands the study back. A completed study offers **Download dossier**.

## Known limits
- Synthetic data only. No real patient data, clinical decision support or causal claims.
- The literature, knowledge, research gap, design, cohort, feasibility, protocol and context agents exist as
  tested code but have no route or screen yet. In the app, a model is reached through protocol suggestions
  and auto mode.
- Auto mode compares findings only with claims already saved for the study. It does not search literature.
- Tests use a stub model and a stand-in for Europe PMC, so behaviour with a live provider is unproven.
- An auto run lives in the server process. After a restart, start it again; it carries on from stored records.
- Stop takes effect before the next model call or run step; a step already executing finishes.
- The check for causal wording is a word list. It does not catch every way of implying cause.
- Evidence strength is a demo rule (never above "limited"), not a grading standard.
- The identifier check covers ID patterns and patient ids held in a dataset, not every possible identifier.
- The capability sandbox limits reviewed code. It is not a safe place for untrusted code.

## Add a capability
Only package capabilities are added this way; service capabilities are described in
[plan/03-capabilities.md](plan/03-capabilities.md).

1. Make `capabilities/<name>/` with `index.js` (a CommonJS function from inputs to outputs, no Node modules,
   no `import`, no network), `fixtures.json` (`[{ "inputs": ..., "expected": ... }]`) and `manifest.json`.
   Copy [the log-rank manifest](capabilities/logrank/manifest.json); the schema is
   `packages/core/capability/manifest.schema.json`.
2. List every file it loads, including `index.js` and `fixtures.json`, in `binding.files`. Give the full
   40-character source commit.
3. Set `integrity.sha256` to the output of:
   ```sh
   node -e "const m=require('./capabilities/<name>/manifest.json');console.log(require('./packages/core/capability/package').readPackage('.',m).sha256)"
   ```
4. As admin, use **Capabilities** to run the gates (integrity, compatibility, fixtures), then approve the
   scope shown. A changed file needs a new version, checksum and approval.
5. To be used from a protocol, its inputs must match a feed in `packages/core/execution/feeds.js`
   (`times`, `first`/`second`, or `rows`).


# Sprint 1 — Foundations

Monday 21 December 2026 to Friday 1 January 2027. Holidays on 25 December and 1 January leave eight working days, roughly 30 focused hours. The sprint plan's overview is in [sprint-plan.md](sprint-plan.md) and the target system in [architecture.md](architecture.md).

**Goal:** an empty app that deploys end to end, with the safety rails that are expensive to add later (RLS roles, money type, scrubbed telemetry, India-only Bedrock config) already in place.

**Done when:**

1. A PR merged to `main` is live on the staging web app within 15 minutes, with no manual steps.
2. The Expo app on a real phone shows "API: ok" from the staging `/health` endpoint.
3. CI runs lint, typecheck and tests on every PR and blocks the merge if any fail.
4. The RLS test passes: connected as `fina_app` with no user id set, every user table returns zero rows.

Code goes to `main` through pull requests. These planning docs stay on the `claude/project-docs` branch.

## Before Monday: accounts with waiting times

Do these over the weekend of 19–20 December. None of them needs code, and each can block a later sprint if it starts late.

| Item | Why now | Notes |
|---|---|---|
| AWS account, root MFA, an admin IAM Identity Center user, billing alarms at $25 / $75 / $150 | Everything in this sprint runs on it | Never use root keys; turn on Cost Explorer |
| Bedrock model access in ap-south-1 for a Sonnet-class and a Haiku-class Claude model; note the India geography inference profile IDs | Approval can take a day; Sprint 5 depends on it | Write the profile IDs into the project notes, not the code |
| Domain name | Needed for CloudFront, OAuth redirect URLs, email | Pick it even if the brand isn't final; renaming later costs a weekend |
| Apple Developer Program | Organization enrolment needs a D-U-N-S number, which can take weeks | Fall back to an individual account if there's no company |
| Google Play developer account and identity verification | The 14-day closed test in Sprint 8 needs a verified account | Start a tester list (target 20 people) |
| Expo account, EAS project | Mobile builds from Sprint 3 | Free tier is enough |
| Sentry project (choose the EU data region), PostHog project (EU cloud) | Wired up this sprint | Neither receives financial data, see architecture §8 |

## Where to start

Start with the monorepo and `packages/domain`, then the database. They have no external dependencies, so the first two days produce working, tested code even if the AWS account or domain is still pending. Infrastructure comes in week 2, when the accounts above have cleared.

First commands, from an empty clone of `main`:

```sh
corepack enable
pnpm init
pnpm add -Dw turbo typescript @types/node vitest eslint prettier
mkdir -p apps/api apps/app packages/{domain,contracts,api-client,db,config} infra docs
```

Add `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `turbo.json` with `build`, `lint`, `typecheck` and `test` pipelines, and a root `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on. Pin Node with `.nvmrc` and `"engines"`.

## Day-by-day

### Day 1 — Mon 21 Dec: monorepo skeleton

- Workspace files above; `packages/config` exports shared `tsconfig`, ESLint (flat config, `typescript-eslint` strict) and Prettier presets.
- Each package gets `src/index.ts`, `package.json` with `lint`, `typecheck`, `test` scripts, and a placeholder test so Turborepo has something to run.
- Branch protection on `main`: PRs required, status checks required (added once CI exists on day 7).
- First PR: `chore: monorepo skeleton`.

Check: `pnpm turbo lint typecheck test` passes from the root.

### Day 2 — Tue 22 Dec: `packages/domain` money type

This is the most important code in the sprint, because every number Fina shows passes through it.

- `Money` = `{ amountMinor: bigint; currency: CurrencyCode }`. `CurrencyCode` is a union of ISO 4217 codes the app supports (start with `INR`, `EUR`, `USD`), with a table of minor-unit exponents (INR 2, JPY 0 if ever added).
- Operations: `add`, `subtract`, `negate`, `compare`, `isZero`, `sum(list)`, `allocate(money, ratios)` (splits without losing paise; remainder goes to the first shares), `multiplyByRate(money, rate: Decimal, rounding)` using `decimal.js` with banker's rounding as the default. Mixing currencies throws.
- Parsing and formatting: `parseMoney("1,23,456.78", "INR")`, `formatMoney(m, "en-IN")` → `₹1,23,456.78`, using `Intl.NumberFormat` so lakh/crore grouping comes from the platform. Compact form for cards: `₹1.2L`, `₹3.4Cr`.
- Property tests with `fast-check`: `add` is commutative and associative; `allocate` always sums back to the input; `parse(format(x)) === x`; no operation ever produces a non-integer minor amount.
- JSON: money serialises as `{ "amountMinor": "12345678", "currency": "INR" }` (string, because JSON numbers lose precision past 2^53). Put the Zod schema for this in `packages/contracts` so the API and clients share it.

Check: 100% branch coverage on `packages/domain`.

### Day 3 — Wed 23 Dec: `packages/db` and row-level security

- `docker-compose.yml` at the root: `pgvector/pgvector` image on Postgres 16, port 5432, a named volume. An init SQL script creates two roles:
  - `fina_owner` owns the schema and runs migrations.
  - `fina_app` gets `SELECT, INSERT, UPDATE, DELETE` on tables, no ownership, no `BYPASSRLS`.
- Drizzle config, `src/schema/users.ts`, and the first migration. `users` has `id uuid`, `email citext unique`, `country_code`, `data_region`, `created_at`, `deleted_at`. Add a second table, `user_settings` (`user_id` FK, `locale`, `currency`), so the RLS test covers a real user-owned table.
- In the migration, for each user-owned table:

  ```sql
  ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
  ALTER TABLE user_settings FORCE ROW LEVEL SECURITY;
  CREATE POLICY user_isolation ON user_settings
    USING (user_id = current_setting('app.user_id', true)::uuid)
    WITH CHECK (user_id = current_setting('app.user_id', true)::uuid);
  ```

- `withUser(userId, fn)` helper: opens a transaction, runs `SELECT set_config('app.user_id', $1, true)` (the `true` makes it transaction-local, same as `SET LOCAL`), then calls `fn(tx)`. Route handlers get only this helper, never the raw pool.
- Tests (Vitest against the compose database, or Testcontainers in CI):
  - As `fina_app` with no user id: `SELECT count(*)` on every table that has a `user_id` column returns 0. The test discovers those tables from `information_schema`, so a new table without a policy fails it.
  - User A inside `withUser(A)` cannot read or write user B's row.
  - After a `withUser` transaction ends, the same pooled connection has no `app.user_id`.
- Lint rule (ESLint `no-restricted-syntax` or a grep in CI) that fails on a plain `SET app.user_id`.

Check: `docker compose up -d && pnpm --filter db test` passes.

### Day 4 — Thu 24 Dec: `apps/api`

- Fastify with `fastify-type-provider-zod`; `@fastify/swagger` publishes `/openapi.json`.
- Routes: `GET /health` (process up) and `GET /health/ready` (database reachable as `fina_app`). Both return `{ status, version, commit }`.
- Config: one Zod schema reads environment variables at boot and exits with a clear message on anything missing. Fields this sprint: `DATABASE_URL`, `SENTRY_DSN`, `APP_ENV`, `BEDROCK_REGION`, `BEDROCK_AGENT_PROFILE_ID`, `BEDROCK_FAST_PROFILE_ID`. The two profile fields are optional until Sprint 5, but when set they must be India-geography profile IDs and the region must be `ap-south-1`; anything else, including a global profile, fails validation.
- Logging: Pino with request ids; a redaction list for `req.body`, `authorization`, `cookie`, and any field named like `amount*`, `description`, `merchant`, `message`.
- Sentry: `@sentry/node` with `sendDefaultPii: false` and a `beforeSend` that drops request bodies, query strings and breadcrumbs' data. Unit test: an event carrying a fake transaction comes out of `beforeSend` without it.
- Worker entrypoint: `src/worker.ts` starts pg-boss and registers one no-op job (`heartbeat`, every 5 minutes) so the second process exists from day one.
- `Dockerfile`: multi-stage, `pnpm deploy --filter api` for a pruned production install, non-root user. One image; the command chooses `node dist/server.js` or `node dist/worker.js`.

Check: `docker build` then `docker run` serves `/health`; `/health/ready` returns ok against the compose database.

### Fri 25 Dec: holiday

### Day 5 — Mon 28 Dec: `apps/app` and the generated client

- `create-expo-app` with the latest SDK and Expo Router, TypeScript template, inside `apps/app`. Fix Metro for the monorepo (`watchFolders` and `nodeModulesPaths`; recent SDKs detect pnpm workspaces, but check).
- Tabs: Home, Money, Chat, Settings, each a placeholder screen.
- Tamagui with a theme in `packages/ui` (colours, spacing, type scale; light and dark). If it fights the monorepo for more than two hours, ship plain React Native styles this sprint and move Tamagui to Sprint 2.
- `packages/api-client`: generated from `/openapi.json` with `openapi-typescript` plus a small `fetch` wrapper, regenerated by a Turborepo task. TanStack Query provider in the app root.
- The Home tab calls `/health` and shows "API: ok" with the version and commit.
- `API_URL` from `app.config.ts` per environment (local, staging).

Check: the app runs on the iOS simulator, an Android emulator and `expo start --web`, and shows "API: ok" against the local API.

### Day 6 — Tue 29 Dec: Terraform for staging

Layout: `infra/modules/cell` (everything for one region) and `infra/envs/staging` (calls the module with small sizes). The EU cell later reuses the same module.

- Bootstrap once by hand: S3 bucket for Terraform state with versioning, and a DynamoDB lock table (or S3 native locking if your Terraform version supports it).
- Module contents:
  - VPC with two public and two private subnets across two AZs; one NAT gateway for staging (about $35 a month; VPC endpoints for ECR, S3, Secrets Manager and CloudWatch can replace it later).
  - ECR repository with a lifecycle rule keeping the last 20 images.
  - ECS cluster; Fargate service `fina-api` with one task of two containers (api, worker) at 0.25 vCPU / 0.5 GB each; ALB with HTTPS (ACM certificate for `api.staging.<domain>`).
  - RDS Postgres 16 `db.t4g.micro`, single-AZ for staging, private subnets, encryption on, 7-day backups, `rds.force_ssl` on. pgvector enabled by `CREATE EXTENSION vector` in a migration.
  - S3 bucket for the web bundle (private) behind CloudFront with origin access control; CloudFront routes `/api/*` to the ALB, so the web app has one origin.
  - Secrets Manager entries for the two database URLs and the Sentry DSN; the task role can read only these.
  - IAM: an OIDC provider for GitHub Actions and a deploy role limited to this repo's `main` branch.
- `terraform plan` output goes in the PR description for review.

Check: `terraform apply` in `envs/staging` completes and the ALB returns 503 (no tasks yet).

### Day 7 — Wed 30 Dec: CI/CD

Two workflows in `.github/workflows/`:

- `ci.yml` on every PR: pnpm install with cache, `turbo lint typecheck test` (affected packages only), Postgres service container for the db tests, `terraform fmt -check` and `validate`. Mark these as required checks on `main`.
- `deploy-staging.yml` on push to `main`:
  1. Assume the deploy role through OIDC (no long-lived AWS keys in GitHub).
  2. Build and push the image tagged with the commit SHA.
  3. Run migrations as a one-off ECS task using the same image and the `fina_owner` secret; stop the deploy if it fails.
  4. Update the ECS service to the new task definition and wait for it to be stable.
  5. `expo export --platform web`, sync to the web bucket, invalidate CloudFront.
  6. Smoke test: `curl https://staging.<domain>/api/health` must report the new commit.

Check: merging a one-line change shows the new commit on staging within 15 minutes.

### Day 8 — Thu 31 Dec: end to end, then write it down

- Install a development build (or Expo Go) on your phone pointed at staging and confirm the Home tab shows "API: ok".
- Walk through the done criteria at the top and fix what fails.
- Root `README.md` with local setup in five commands; `docs/runbook.md` for deploy, rollback (redeploy the previous SHA) and reading logs.
- Tear-down check: staging should cost about $60–80 a month (NAT, ALB, RDS micro, Fargate). Add a schedule to scale the service to zero tasks from 1 AM to 8 AM IST if you want it lower.

### Fri 1 Jan: holiday

## If the sprint runs short

Cut in this order, and carry the item into the first days of Sprint 2:

1. Tamagui theme (plain styles are fine for placeholder screens).
2. CloudFront for the web app (serve the API alone; the web bundle can wait a week).
3. The pg-boss heartbeat job.

Do not cut the RLS roles and test, the money type, the scrubbing `beforeSend`, or the Bedrock config check. Each is a small task now and a painful retrofit after real data and real users exist.

## Changes this sprint carries from the architecture review

| Architecture change | Where it lands in Sprint 1 |
|---|---|
| RLS works with pooled connections (`SET LOCAL`, non-owner app role, `FORCE`) | Day 3 |
| Bedrock pinned to the India geography profile, fails closed | Day 4 config schema |
| No financial data in Sentry, PostHog or push payloads | Day 4 `beforeSend` and log redaction; push and PostHog rules apply from Sprint 2 |
| Buffered, guarded answers instead of raw token streaming | Sprint 5 (no agent yet) |
| Grounding covers every number | Sprint 5–6 |
| DPDP additions (18+ gate, grievance contact, breach runbook) | Sprint 2 and Sprint 8 |

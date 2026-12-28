# Fina

A personal finance app for web, iOS and Android. TypeScript monorepo: an Expo app, a Fastify API with a pg-boss worker, and Postgres with row-level security.

## Local setup

Needs Node 22 (see `.nvmrc`), Docker, and Corepack (ships with Node).

```sh
corepack enable && pnpm install
docker compose up -d --wait                  # Postgres 16 + pgvector, roles fina_owner and fina_app
cp apps/api/.env.example apps/api/.env       # PowerShell: Copy-Item
pnpm --filter @fina/api migrate:dev          # schema, row-level security, job queue
pnpm --filter @fina/api dev                  # API on :3000; then, in a second terminal:
pnpm --filter @fina/app web
```

The worker runs with `pnpm --filter @fina/api dev:worker` in a third terminal when you need it. The web app opens on http://localhost:8081 with the sign-in screen. Enter any email address: there is no email service yet, so the 6-digit code is printed in the API's terminal. The first sign-in goes to the consent screen; agree to the required items to continue. Seven onboarding steps follow. After that, the Home tab should read "API: ok", and the Money tab is where accounts and transactions are added. For the iOS simulator or an Android emulator, run `pnpm --filter @fina/app ios` or `android` instead of `web`. A phone on the same Wi-Fi needs the laptop's address: `API_URL=http://192.168.x.y:3000 pnpm --filter @fina/app start`.

After pulling changes, run `pnpm install` and `pnpm --filter @fina/api migrate:dev` again.

## Branches

There are two lasting branches, `main` and `testing`. Work happens on a short-lived branch, and its PR targets `testing`; delete the branch once it is merged. After the test round at the end of every second sprint, a PR takes `testing` into `main`. Merge that one with a merge commit, not a squash, so the two branches keep the same history, and do not delete `testing`.

Before opening a PR:

```sh
pnpm turbo lint typecheck test   # the db and api tests need the compose database running
pnpm format:check
```

## Test accounts

`pnpm --filter @fina/api test-accounts` creates five accounts in the local database, with invented people and payments from the last four months. Start the API, sign in with one of the addresses, and take the code from the API's terminal.

| Address                | Situation                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `new@fina.test`        | Signed up a moment ago. Opens on the consent screen                                   |
| `halfway@fina.test`    | Left onboarding after three steps. Opens on fixed costs                               |
| `salaried@fina.test`   | Steady salary, saves every month. Bank, credit card and cash accounts                 |
| `debt@fina.test`       | Little left each month. Owes on a credit card, a personal loan and a scooter loan     |
| `freelancer@fina.test` | Income in uneven lumps. Many payments, a good number without a category, and a wallet |

Running it again deletes these five and creates them afresh, so anything changed in them is lost. Other accounts are left alone. It refuses to run unless `APP_ENV=local` and the database is on the same computer, and the container image does not include it. The people are in `apps/api/src/test-accounts/people.ts`; never add anything from a real statement.

## Google sign-in

"Continue with Google" works on web once `apps/api/.env` has `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from a Google "Web application" client whose redirect address is `http://localhost:3000/auth/callback/google`. Restart the API after changing them. Without them the button says Google sign-in is not available.

- Google and an email code reach the same account when the address is the same.
- Only Gmail and Google Workspace addresses are accepted. For any other address Google cannot say who holds it today, so those people use an email code.
- Fina asks Google for the email address only, and does not store Google's tokens.
- The button is hidden on iOS and Android, which need Google clients of their own.

## Importing statements

Open an account and choose "Import a statement". It takes PDF, Excel `.xlsx` and `.xls`, and CSV or other separated text, up to 5 MB and 10,000 lines. A PDF with a password is opened with the password the person enters, which is not kept. Excel files with a password, and scanned PDFs, are refused with an explanation. Banks often name plain text files `.xls`; those work.

A PDF holds text at places on a page and no table. `pdf-table.ts` works out the rows and columns from those places, and the rest is the same as for other files. `read-pdf.ts` gets the text in a separate thread, which is stopped after 20 seconds or 600 MB.

Old `.xls` files are read by SheetJS, installed from its own site because npm only has old versions with known security faults.

Reading files is in `apps/api/src/imports/read-file.ts`. Finding columns, dates and amounts is in `statement.ts` next to it.

## Categories

Every transaction is sorted when it is added, imported or its description changes. The first of these that fits decides:

1. What the person chose for the same payee before (`category_rules`), for money going the same way.
2. What banks write themselves: ATM withdrawals, charges, interest, salary (`apps/api/src/categories/guess.ts`).
3. Companies, then words like "bakery" in a shop's name (`packages/jurisdictions/src/<country>/merchants.ts`).

Otherwise it stays without a category, and Money offers it for sorting. Payments to people do, since nothing says what they were for. Only who was paid is looked at, because UPI apps write their own names in the note.

- The categories are in `packages/domain/src/categories.ts`. Their ids are stored, so never rename one.
- `category_chosen` marks what a person picked by hand. Nothing automatic changes it.
- Transactions from before categories were added have none. Undo and repeat their import to sort them.
- `apps/api/src/categories/sample.ts` is a made-up labelled sample. The tests fail when a bank drops below 85% right. Never add lines from a real statement.

## Usage analytics

Sign-up and onboarding progress goes to [PostHog](https://posthog.com), only for people who turned on "Share usage analytics". It is off until `apps/app/.env` (copy `apps/app/.env.example`) has `POSTHOG_KEY`, the project token that starts with `phc_`. Restart the web app after changing it. For staging, set the repository variable `STAGING_POSTHOG_KEY`.

| Event                       | Sent when                                      |
| --------------------------- | ---------------------------------------------- |
| `signup_completed`          | A new account agrees on the consent screen     |
| `onboarding_step_completed` | A step is finished the first time, with `step` |
| `onboarding_completed`      | The last step is finished                      |

- Events carry the Fina account ID and nothing about the person. `apps/app/src/analytics.ts` lists every event; keep amounts, merchants and typed text out of it.
- There is no `signup_started`: nobody has agreed to anything at that point.
- In a new PostHog project, turn on discarding of client IP data (Settings > Project > General).

## Layout

| Path                     | What                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`               | Fastify API (sign-in under `/auth`, `/me`, `/consents`, `/profile`, `/accounts`, `/transactions` and their categories, `/imports`, health checks, `/openapi.json`), pg-boss worker, migration and bootstrap entrypoints, Dockerfile |
| `apps/app`               | Expo Router app: sign-in, consent and onboarding screens, then Home, Money, Chat, Settings tabs                                                                                                                                     |
| `packages/domain`        | `Money` (bigint minor units), parsing, formatting and the calculations in `src/calc`. Every number Fina shows passes through it                                                                                                     |
| `packages/contracts`     | Zod schemas shared by the API and clients, including the money JSON codec                                                                                                                                                           |
| `packages/api-client`    | Typed client generated from the API's OpenAPI document                                                                                                                                                                              |
| `packages/db`            | Drizzle schema, migrations, `withUser()`, row-level security tests                                                                                                                                                                  |
| `packages/jurisdictions` | What differs by country: currency, locale, consent and legal texts, tax and savings rules, merchants                                                                                                                                |
| `packages/config`        | Shared ESLint and Prettier presets                                                                                                                                                                                                  |
| `infra`                  | Terraform for AWS and the local Postgres init script. Deploys and operations: [infra/README.md](infra/README.md)                                                                                                                    |

## Rules the code enforces

- Route handlers reach the database only through `withUser(db, userId, fn)`, which sets `app.user_id` for one transaction. ESLint rejects a plain `SET app.user_id`.
- Signed-in routes use `preHandler: app.requireUser` and then `req.withUser(fn)`, which is `withUser()` for the session's user. After a change, `fn` returns the response body: `reply.send()` inside it would answer before the commit.
- Only Better Auth uses `createAuthDb()`, the pool that can read sessions and pending codes. `withUser()` sees no rows in those tables.
- Sign-in codes last 10 minutes and 5 attempts, with 3 sends per address per 15 minutes. The answer to the third send carries `nextSendInSeconds`, which greys out "Send a new code" in the app. Sessions last 30 days from last use. Codes are printed only when `APP_ENV=local`; elsewhere, asking for one answers 503 until an email service is added.
- The app opens only after every required consent is agreed to in its current wording. `consents` rows are never changed or deleted: each decision is a new row, and the newest one counts.
- Routes that handle financial data add `requireConsent` after `app.requireUser`: 403 until the required consents are given.
- Onboarding answers are in `profiles`, saved step by step, so the app resumes at `onboarding_step`. Settings > About you changes them later through the same `PATCH /profile`.
- Accounts are in `money_accounts` (`accounts` belongs to Better Auth) and money owed is negative. A balance is never stored: it is the opening balance plus every transaction from `opening_date` on, added up in SQL. Earlier transactions are history: they are listed, and the opening balance already includes them.
- An imported statement is read in memory and never stored or logged. Account, card and reference numbers in descriptions and file names are cut to their last four digits before saving.
- Importing the same statement again adds nothing: each imported transaction keeps a `dedupe_hash` of its account, date, amount and full description. Undoing an import deletes its `import_batches` row, and its transactions go with it.
- Foreign keys are checked without row-level security. A table that refers to another user-owned table includes `user_id` in the key, as `transactions` does, or people could attach rows to someone else's.
- The API and worker connect as `fina_app`, which cannot bypass row-level security. `/health/ready` reports unavailable when connected as any other role.
- Money is `{ amountMinor: bigint, currency }` in code and `{ "amountMinor": "123", "currency": "INR" }` in JSON. No floats.
- Calculations in `packages/domain/src/calc` take every rate as an argument and return the inputs they used. Tests cover every branch, and check figures worked out separately in `packages/domain/examples`.
- Tax and savings figures live in `packages/jurisdictions/src/<country>/rules.ts`, each with its dates and an official source. `migrate:dev` copies them to `rule_params`, which the API can only read. When a rule's dates have passed and nothing newer is recorded, it comes back marked `outdated`.
- Logs and Sentry never carry request bodies, query strings, or fields named like amounts, balances, descriptions, notes, merchants or messages.
- Bedrock settings must name ap-south-1 and an India geography profile (`in.`); anything else stops the API at boot.

## Changing the API

After changing a route, regenerate the client and commit it. CI fails if it is stale.

```sh
pnpm --filter @fina/api-client generate
```

## Changing a consent or legal text

Edit the Markdown in `packages/jurisdictions/in/legal`, then regenerate and commit. Any change to a file changes its version, so everyone is asked for that item again.

```sh
pnpm --filter @fina/jurisdictions generate
```

## New migration

Edit `packages/db/src/schema`, then `pnpm --filter @fina/db db:generate`. Any new table with a `user_id` column needs `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy; the RLS test finds such tables on its own and fails until they have one.

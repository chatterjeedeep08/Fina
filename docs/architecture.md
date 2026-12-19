# Fina architecture

Fina is an AI agent that helps people build a stable financial base: an emergency fund, controlled spending, paid-down debt, and savings toward goals. At launch it does education and planning only. It never recommends a specific security, fund or insurance product, which keeps it outside investment-adviser rules (SEBI in India, MiFID II in the EU, the SEC in the US).

This document describes the target system for the India launch and how it grows into the EU and other markets. Assumptions are marked **[A]**. Each one is a choice made to keep moving, and can be revisited.

## 1. Shape of the system

One backend deployment serves three clients: web, Android and iOS. The backend is a modular monolith: one codebase, one container image, one database, split into modules with clear boundaries. A solo developer cannot afford the operational cost of microservices, and a module boundary can become a service boundary later if a part of the system needs to scale on its own.

The three clients come from one codebase too. Expo (React Native with Expo Router) builds the iOS app, the Android app and a static web app from the same screens. **[A]** If the web app later needs things React Native Web handles badly, such as a public marketing site with heavy SEO, that part moves to a separate Next.js site; the logged-in app stays on Expo.

```mermaid
flowchart LR
    subgraph Clients
        W[Web app<br/>Expo web, static]
        A[Android app<br/>Expo]
        I[iOS app<br/>Expo]
    end

    subgraph AWS["AWS ap-south-1 (Mumbai) — one deployment"]
        CF[CloudFront<br/>+ WAF]
        S3W[(S3<br/>web bundle)]
        ALB[Application<br/>Load Balancer]
        subgraph ECS["ECS Fargate service: fina-api"]
            API[API process<br/>Fastify]
            WK[Worker process<br/>pg-boss jobs]
        end
        RDS[(RDS PostgreSQL<br/>+ pgvector)]
        S3F[(S3<br/>uploads, exports)]
        SM[Secrets Manager<br/>+ KMS]
        BR[Amazon Bedrock<br/>Claude, India geo profile]
        SES[SES email]
    end

    EXPO[Expo Push<br/>APNs / FCM]
    OBS[Sentry + PostHog]

    W --> CF
    CF --> S3W
    CF -->|/api| ALB
    A --> ALB
    I --> ALB
    ALB --> API
    API --> RDS
    WK --> RDS
    API --> S3F
    WK --> S3F
    API --> BR
    WK --> BR
    API --> SM
    WK --> SES
    WK --> EXPO
    API -.-> OBS
    W -.-> OBS
    A -.-> OBS
    I -.-> OBS
```

"One place" means one AWS account and one region per market cell. India runs in ap-south-1. The web bundle, the API and the database sit behind one domain (`app.fina…` for the web app, `/api` for the backend), so the web app has no cross-origin setup. The mobile apps call the same API directly.

The API and the background worker are the same image started with different commands, so there is one build and one deploy pipeline. Both run as tasks in one ECS service at launch (two containers per task); they split into two services when the worker needs different scaling.

## 2. Stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript everywhere | One language for API, web and mobile; shared types and validation schemas |
| Monorepo | pnpm workspaces + Turborepo | Cached builds and tests across apps and packages |
| Clients | Expo (React Native, Expo Router), EAS Build and EAS Submit | One UI codebase for iOS, Android and web; managed store builds |
| UI kit | Tamagui **[A]** | Works on native and web with one styling system |
| Client data | TanStack Query + generated API client | Caching, offline-friendly reads, retries |
| API | Fastify + Zod + OpenAPI (via `fastify-type-provider-zod`) | Fast, typed, publishes an OpenAPI spec the clients are generated from |
| Auth | Better Auth, self-hosted in our Postgres | User identities stay in our region; email OTP, Google, Sign in with Apple, passkeys later |
| Database | PostgreSQL 16+ on RDS, Drizzle ORM and migrations | Relational data fits finance; pgvector avoids a separate vector store |
| Jobs | pg-boss (queue in Postgres) | No Redis to run; jobs share transactions with data |
| Money | Integer minor units (`bigint`) + ISO 4217 currency code; `decimal.js` for rates | No floating-point money |
| LLM access | Vercel AI SDK with Bedrock as the default provider | Provider abstraction; swap to Anthropic API, Vertex or Azure OpenAI by config |
| Models | Claude Sonnet-class for the agent, Haiku-class for classification and categorization fallback **[A]** | Strong tool use; cheap model for bulk work |
| Embeddings | Bedrock embedding model (Titan or Cohere) **[A]** | Same provider and region |
| Infra as code | Terraform | Widely documented, reviewable plans |
| CI/CD | GitHub Actions; EAS for mobile builds; OTA updates via EAS Update | Free tier is enough at launch |
| Observability | Sentry (errors, traces), PostHog EU cloud (product analytics, flags), CloudWatch (logs, metrics) | Low setup cost |
| Email | Amazon SES | In-region, cheap |
| Push | Expo Notifications (APNs, FCM) | One API for both platforms |

Why AWS: Bedrock serves Claude from an India endpoint ([AWS blog](https://aws.amazon.com/blogs/machine-learning/amazon-bedrock-expands-claude-model-availability-to-india-cross-region-inference/)), so prompts that contain a user's finances can stay in the country. AWS also offers *global* cross-region inference for Claude in India, which can route requests outside the country; Fina uses only the India geography inference profile, pins its ID in config, and refuses to start if the configured profile is not an India one, and the same account later gets an EU cell in Frankfurt. ECS Fargate is used instead of App Runner because AWS has [changed App Runner's availability](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) for new customers.

## 3. Repository layout

```
fina/
├── apps/
│   ├── api/            # Fastify server + worker entrypoint (one image)
│   └── app/            # Expo app: iOS, Android, web
├── packages/
│   ├── domain/         # Pure business logic: money, calc engine, categorization rules
│   ├── contracts/      # Zod schemas shared by API and clients; OpenAPI source
│   ├── api-client/     # Generated typed client
│   ├── db/             # Drizzle schema, migrations, seed data
│   ├── agent/          # Agent orchestrator, tools, prompts, guardrails
│   ├── jurisdictions/  # Country packs: IN first (rules, tax limits, copy, corpus)
│   ├── ui/             # Shared components and design tokens
│   └── config/         # tsconfig, eslint, prettier presets
├── evals/              # Agent evaluation cases and runner
├── infra/              # Terraform: network, ECS, RDS, S3, CloudFront, IAM
└── docs/
```

`packages/domain` has no I/O. Every number Fina shows a user comes from a function in this package, so it can be tested exhaustively and the LLM never does arithmetic.

## 4. Backend modules

Modules talk through their public TypeScript interfaces, never through each other's tables.

```mermaid
flowchart TB
    subgraph api["apps/api"]
        GW[HTTP layer<br/>auth, rate limits, validation]
        subgraph mods[Modules]
            ID[identity<br/>users, sessions, devices]
            PR[profile<br/>income, household, risk appetite]
            CO[consent & privacy<br/>consents, export, deletion, audit]
            JU[jurisdiction<br/>country pack loader]
            LE[ledger<br/>accounts, transactions]
            IM[import<br/>CSV parsing, dedupe]
            CA[categorization<br/>rules, merchant map, LLM fallback]
            BU[budgets]
            GO[goals & plans]
            CE[calc engine<br/>from packages/domain]
            AG[agent<br/>chat, tools, memory, guardrails]
            KN[knowledge<br/>RAG corpus]
            NU[nudges & notifications]
        end
    end

    GW --> mods
    IM --> LE
    IM --> CA
    BU --> LE
    GO --> CE
    BU --> CE
    AG --> LE
    AG --> BU
    AG --> GO
    AG --> CE
    AG --> KN
    AG --> PR
    AG --> JU
    NU --> BU
    NU --> GO
    KN --> JU
    CE --> JU
```

| Module | Responsibility |
|---|---|
| identity | Sign-up, sign-in, sessions, device registration for push |
| profile | Country, currency, income, dependants, fixed costs, risk appetite, onboarding state |
| consent & privacy | Versioned consent records, data export (JSON + CSV zip), account deletion, audit log of sensitive access |
| jurisdiction | Loads the user's country pack: currency, number formats, tax year, rule parameters, enabled tools, disclaimers |
| ledger | Accounts (bank, card, cash, loan, wallet), transactions, balances, recurring series |
| import | CSV and XLS statement parsing with per-bank templates, column mapping UI fallback, duplicate detection |
| categorization | Rules first, merchant dictionary second, Haiku-class model for the remainder; user corrections become rules |
| budgets | Monthly budgets by category, rollover, alerts |
| goals & plans | Goals (emergency fund, debt payoff, purchase, retirement) and structured plans with monthly targets |
| calc engine | Emergency fund target, savings projections, debt avalanche and snowball schedules, SIP/recurring-deposit future value, inflation adjustment, loan EMI |
| agent | Conversations, the tool-using loop, long-term memory, guardrails |
| knowledge | Curated, versioned documents per country, chunked and embedded, searched by the agent |
| nudges | Scheduled jobs: weekly check-in, budget overrun, goal milestones, bill reminders |

Bank linking (India Account Aggregator, Plaid, PSD2 providers) is a v1.1 module, `connections`, that writes into `ledger` through the same interface `import` uses.

## 5. Data model

```mermaid
erDiagram
    USER ||--|| PROFILE : has
    USER ||--o{ CONSENT : grants
    USER ||--o{ ACCOUNT : owns
    ACCOUNT ||--o{ TRANSACTION : contains
    TRANSACTION }o--|| CATEGORY : "classified as"
    USER ||--o{ CATEGORY_RULE : defines
    USER ||--o{ IMPORT_BATCH : uploads
    IMPORT_BATCH ||--o{ TRANSACTION : produces
    USER ||--o{ BUDGET : sets
    BUDGET ||--o{ BUDGET_LINE : has
    BUDGET_LINE }o--|| CATEGORY : for
    USER ||--o{ GOAL : sets
    GOAL ||--o{ PLAN : "followed via"
    PLAN ||--o{ PLAN_STEP : has
    USER ||--o{ CONVERSATION : has
    CONVERSATION ||--o{ MESSAGE : has
    MESSAGE ||--o{ TOOL_CALL : makes
    USER ||--o{ MEMORY_FACT : "remembered about"
    MEMORY_FACT }o--o| MESSAGE : "sourced from"
    JURISDICTION ||--o{ RULE_PARAM : defines
    JURISDICTION ||--o{ KNOWLEDGE_DOC : has
    KNOWLEDGE_DOC ||--o{ KNOWLEDGE_CHUNK : "split into"
    USER }o--|| JURISDICTION : "lives in"
    USER ||--o{ AUDIT_EVENT : "subject of"

    USER { uuid id text email text country_code text data_region timestamptz deleted_at }
    PROFILE { uuid user_id text currency bigint monthly_income_minor int dependants text risk_appetite }
    ACCOUNT { uuid id text type text name text currency bigint opening_balance_minor }
    TRANSACTION { uuid id date booked_on bigint amount_minor text currency text description text merchant uuid category_id text source text dedupe_hash }
    GOAL { uuid id text kind text name bigint target_minor date target_date text status }
    PLAN { uuid id uuid goal_id jsonb assumptions text created_by int version }
    MEMORY_FACT { uuid id text key jsonb value text source float confidence timestamptz confirmed_at }
    RULE_PARAM { text jurisdiction text key jsonb value date valid_from date valid_to text source_url }
    KNOWLEDGE_CHUNK { uuid id text content vector embedding text source_url date valid_from }
```

Every user-owned table carries `user_id` and is protected by Postgres row-level security as a second line of defence behind application checks. RLS only works under these rules, enforced in `packages/db`:

- Every request that touches user data runs inside a transaction that first calls `SET LOCAL app.user_id = '<uuid>'`. `SET LOCAL` ends with the transaction, so a pooled connection never carries one user's id into another request. Plain `SET` is banned by a lint rule.
- The API and worker connect as `fina_app`, a role that owns no tables and does not have `BYPASSRLS`. Migrations run as `fina_owner`. Every user table also gets `ALTER TABLE … FORCE ROW LEVEL SECURITY` so the policy applies even to the owner.
- Policies read `current_setting('app.user_id', true)`; when it is unset the comparison is null and the query returns no rows, so a forgotten `SET LOCAL` fails closed.
- A test in CI connects as `fina_app` without setting the user id and asserts every user table returns zero rows. Sensitive free text (transaction descriptions, memory facts, messages) is encrypted at rest by RDS/KMS; field-level encryption is added for the few columns that would identify a person if leaked (phone, PAN if ever collected).

`RULE_PARAM` holds every country-specific number with a validity window and a source link: India's 80C limit, new-regime tax slabs, PPF rate, EPF contribution rate. When the budget changes them, a new row is added; old plans keep the numbers they were built with.

## 6. The agent

The agent is a tool-using loop. The model reads the conversation, the user's profile summary and long-term memory, then calls tools to get facts and run calculations. It writes the answer from tool results. It never invents a balance or does arithmetic in text.

```mermaid
sequenceDiagram
    autonumber
    participant U as User (app)
    participant API as API /agent/chat (SSE)
    participant IG as Input guard
    participant O as Orchestrator
    participant M as LLM (Bedrock)
    participant T as Tools
    participant OG as Output guard
    participant DB as Postgres

    U->>API: message
    API->>IG: scope + injection + PII checks
    IG-->>API: ok / redirect
    API->>O: run(user, conversation)
    O->>DB: load profile, memory facts, jurisdiction pack
    O->>M: system prompt + context + tool schemas
    loop until final answer or 8 steps
        M-->>O: tool call(s)
        O->>T: execute with user-scoped access
        T->>DB: query / compute
        T-->>O: structured result
        O->>M: tool result
    end
    M-->>O: draft answer
    O->>OG: product-advice check, number grounding, disclaimers
    OG-->>O: pass / rewrite / block
    O-->>API: tool cards (as produced) + checked answer
    API-->>U: SSE: cards, then answer text
    O->>DB: store messages, tool calls, proposed memory facts
```

Streaming and the output guard conflict: text that has already reached the user cannot be checked and withdrawn. At launch the orchestrator buffers the answer text, runs the output guard, and only then sends it. What streams while the user waits is progress: a status line per tool call ("Looking at your last three months of spending") and each tool-result card as soon as its tool returns, since cards render tool output directly and carry no generated text. Typical turns take 3–8 seconds, which the progress events cover. If latency becomes a problem, the next step is sentence-level streaming with the guard run per sentence, not ungated token streaming.

### Tools

| Tool | What it returns |
|---|---|
| `get_profile` | Income, household, country, currency, stated risk appetite |
| `get_accounts` | Accounts with current balances |
| `get_transactions` | Filtered transactions (date range, category, merchant, amount) with totals |
| `get_spending_summary` | Spend by category and month, with averages and trend |
| `get_recurring` | Detected subscriptions, EMIs, salary |
| `get_budget` / `propose_budget` | Current budget vs actuals; a draft budget the user can accept |
| `get_goals` / `propose_goal` | Goals and progress; a draft goal the user can accept |
| `calc_emergency_fund` | Target and months to reach it at a given saving rate |
| `calc_debt_payoff` | Avalanche and snowball schedules, interest saved |
| `calc_savings_projection` | Future value of recurring savings with inflation, per-country default rates |
| `calc_loan_emi` | EMI, total interest, prepayment effect |
| `search_knowledge` | Passages from the country corpus with source links and validity dates |
| `remember` | Proposes a long-term memory fact for the user to confirm |

Write tools only propose. A budget, goal or memory fact the agent suggests appears as a card the user accepts or edits, so the agent never changes a user's data on its own.

### Memory

Long-term memory is a table of typed facts (`MEMORY_FACT`): goals, income changes, family events, stated preferences, risk appetite. Each fact records where it came from (onboarding, a message, user edit) and whether the user confirmed it. The orchestrator loads confirmed facts plus a short rolling summary of recent conversations into every request. Users can view, edit and delete their memory from settings; deletion is real deletion.

### Guardrails

- Input guard: a Haiku-class classifier tags each message as in scope (personal finance, budgeting, debt, saving, tax basics), adjacent (general economics) or out of scope. Out-of-scope messages get a short redirect. It also flags prompt-injection patterns in pasted content and in imported transaction descriptions.
- Product-advice rule: the system prompt and the output guard block naming a specific stock, fund, scheme provider or insurance policy as something to buy. Asset classes and government schemes by type ("a PPF account", "an index fund") are allowed as education, with the country disclaimer.
- Number grounding: every number in the answer (currency amounts, percentages, counts of months or years, dates, rates) must match a value present in a tool result or the user's own message in the same turn, within rounding. A mismatch triggers one regeneration, then a fallback answer without the number. Small integers used as ordinary words ("two options", "step 3") are exempt.
- Crisis handling: messages showing severe distress (debt crisis, mentions of self-harm) get a fixed, reviewed response with local helplines and debt-counselling resources, not a generated plan.
- Limits: per-user daily message and token quotas, maximum 8 tool steps per turn, per-request timeout.

### Evals

`evals/` holds conversation cases with expected tool calls and graded answers: arithmetic traps, advice-boundary probes, injection attempts in CSV descriptions, Hindi/Hinglish phrasing, and jurisdiction mix-ups. CI runs the fast subset on every change to `packages/agent`; the full set runs nightly and before each release. A release is blocked if the advice-boundary or grounding pass rate drops.

## 7. Jurisdictions

A jurisdiction pack is a folder in `packages/jurisdictions/<country>` plus rows in `RULE_PARAM` and `KNOWLEDGE_DOC`.

```mermaid
flowchart LR
    U[User country = IN] --> L[Jurisdiction loader]
    L --> C[Currency, locale, tax year<br/>INR, en-IN, Apr–Mar]
    L --> P[Rule params<br/>80C limit, slabs, PPF rate…]
    L --> T[Enabled tools<br/>e.g. calc_ppf, old vs new regime]
    L --> D[Disclaimers and copy]
    L --> K[Knowledge corpus filter]
    L --> R[Data region<br/>ap-south-1]
```

India is the only pack at launch. Each later market adds a pack and, where data residency needs it, a new cell (section 9).

## 8. Security and privacy

Designed for GDPR from the start. GDPR does not cover everything India's DPDP Act asks for. The DPDP Rules were notified in November 2025 and most obligations apply 18 months later, around May 2027, a few weeks after the India launch, so Fina launches compliant rather than retrofitting. On top of the GDPR baseline:

- Age gate: users confirm they are 18 or older at sign-up. Fina does not serve minors at launch, because processing a child's data needs verifiable parental consent.
- Breach notification: a written runbook for notifying the Data Protection Board and affected users, with the contact path tested before launch.
- Grievance contact: a named contact in the app and privacy notice who answers data requests within the period the Rules set.
- Notice and consent in plain language, itemising what is collected and why, with withdrawal as easy as giving consent.

- Consent: versioned records for terms, privacy notice, AI processing, marketing and analytics; analytics stays off until consent.
- Rights: self-serve data export (zip of JSON and CSV, built by a worker job, link expires in 24 hours) and account deletion (soft delete, then hard delete of all user rows, S3 objects and vector chunks within 30 days; backups age out on their retention cycle).
- Data leaving the region: Expo's push service, Sentry and PostHog run outside India. Push payloads carry only generic text and an id ("Your weekly check-in is ready"), never amounts, merchants or balances; the app fetches the details over the API. Sentry and PostHog get scrubbed events: request bodies, transaction fields and message text are stripped by a `beforeSend` filter, and PostHog receives event names and non-financial properties only.
- Minimisation: no PAN, Aadhaar or account numbers at launch. CSV imports keep the last four digits of an account number at most.
- LLM data handling: Bedrock does not use prompts for training; prompts and tool results are not logged in plain text outside our database; Sentry and PostHog get scrubbed events.
- Access: least-privilege IAM roles per process, secrets in Secrets Manager, RDS in private subnets, TLS everywhere, WAF rate limits, RLS on user tables, audit log for admin and support access.
- Mobile: tokens in secure storage (Keychain/Keystore), optional biometric lock, certificate pinning considered for v1.1, OWASP MASVS L1 checklist before launch.
- EU AI Act: Fina avoids creditworthiness scoring and similar high-risk uses. It will show users they are talking to an AI and keep model and prompt versions per message for traceability.

## 9. Environments and deployment

```mermaid
flowchart LR
    DEV[Local<br/>docker compose: Postgres] --> PR[Pull request<br/>lint, typecheck, unit, evals-fast]
    PR --> MAIN[main branch]
    MAIN --> STG[staging<br/>ap-south-1, small instances]
    STG -->|manual promote| PROD[production<br/>ap-south-1]
    MAIN --> EAS[EAS Build<br/>internal + TestFlight + Play internal]
    EAS -->|release| STORES[App Store / Play Store]
    MAIN --> OTA[EAS Update<br/>JS-only fixes to installed apps]
```

- Database migrations run as a one-off ECS task before the new API version starts; migrations must be backward-compatible with the previous release.
- Backups: RDS automated backups (14 days) plus point-in-time recovery; a restore drill before launch.
- Cells for later markets: the same Terraform module is applied in eu-central-1 for EU users with its own database. A small global directory (user email hash → region) routes sign-in to the right cell. Users never move between cells unless they request it.

Estimated monthly infra cost at launch scale (under 5,000 users) **[A]**: Fargate (2 small tasks) ~$40–60, RDS db.t4g.small Multi-AZ ~$60–70, CloudFront/S3/SES/Secrets ~$10–20, LLM usage depends on quotas, budget $0.05–0.15 per active user per month. Staging runs single-AZ and scales to zero tasks at night.

## 10. What is deliberately left out of v1

- Bank linking (v1.1: Account Aggregator in India through a regulated FIU partner, since only regulated entities can register as FIUs; Plaid and PSD2 providers for later markets).
- Product recommendations, portfolio tracking, credit scores.
- A self-hosted open model for categorization (added when Haiku-class costs justify it).
- Multi-user households and shared budgets.
- Paid plans (free at launch **[A]**; RevenueCat for store subscriptions when added).

## 11. Open questions for Deep

1. Brand and domain name for the app and API.
2. Apple developer account as an individual or an organization. An organization account needs a D-U-N-S number, which can take weeks; start early if a company exists.
3. Languages at launch: English only, or English plus Hindi.
4. Whether to collect the old/new tax regime choice in onboarding (needed for tax-aware advice in India).

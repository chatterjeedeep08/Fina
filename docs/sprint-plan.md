# Fina sprint plan

Two-week sprints, Monday to the second Friday. Sprint 1 starts Monday 21 December 2026, two weeks later than first planned because no code was written in the original Sprint 1 (7–18 Dec). Ten sprints take Fina to both app stores in India by 7 May 2027; six more cover v1.1 (bank linking) and the EU launch.

Assumptions: one developer working with AI coding help, roughly 35–40 focused hours a week, and a slower Sprint 1 over the holidays. A detailed day-by-day plan for Sprint 1 is in [sprint-1.md](sprint-1.md). Each sprint ends with a working build on staging and, from Sprint 3, an internal mobile build. The architecture these sprints build is in [architecture.md](architecture.md).

```mermaid
gantt
    title Fina roadmap
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section Launch (India)
    S1 Foundations               :s1, 2026-12-21, 12d
    S2 Auth, onboarding, IN pack :s2, 2027-01-04, 12d
    S3 Ledger and CSV import     :s3, 2027-01-18, 12d
    S4 Budgets and calc engine   :s4, 2027-02-01, 12d
    S5 Agent v1                  :s5, 2027-02-15, 12d
    S6 Agent v2 - memory, RAG, guards :s6, 2027-03-01, 12d
    S7 Goals, plans, nudges      :s7, 2027-03-15, 12d
    S8 Privacy, security, closed beta :s8, 2027-03-29, 12d
    S9 Beta fixes and polish     :s9, 2027-04-12, 12d
    S10 Store release            :s10, 2027-04-26, 12d
    section v1.1 and EU
    S11 AA partner integration   :s11, 2027-05-10, 12d
    S12 Connections UX and sync  :s12, 2027-05-24, 12d
    S13 Subscriptions            :s13, 2027-06-07, 12d
    S14 EU cell and residency    :s14, 2027-06-21, 12d
    S15 EU pack and GDPR review  :s15, 2027-07-05, 12d
    S16 EU beta and launch       :s16, 2027-07-19, 12d
    section Store gates
    Apple + Google accounts      :milestone, 2027-01-01, 0d
    Play closed test (12 testers, 14 days) :crit, 2027-03-29, 14d
    Store submission             :milestone, 2027-04-30, 0d
```

## Long-lead items to start in Sprint 1

These have waiting times outside our control, so they start now even though the work that needs them comes later.

- Apple Developer Program enrolment. An organization account needs a D-U-N-S number, which can take a few weeks.
- Google Play developer account and identity verification. A new personal account must run a closed test with at least 12 testers for 14 continuous days before it can publish to production ([Play Console help](https://support.google.com/googleplay/android-developer/answer/14151465)). Start collecting 15–20 testers in January.
- Domain name, Google and Apple OAuth clients, AWS account with billing alerts, Bedrock model access in ap-south-1.
- Shortlist of India Account Aggregator partners for v1.1 (only regulated entities can be FIUs, so Fina needs a partner or a licensed route). First calls in February.

---

## Launch track (India)

### Sprint 1 — Foundations (21 Dec – 1 Jan, reduced)

Goal: an empty app that deploys end to end.

- Monorepo: pnpm, Turborepo, TypeScript project references, ESLint, Prettier, Vitest.
- `apps/api`: Fastify with health check, Zod + OpenAPI, structured logging, Sentry with a scrubbing `beforeSend`, config loading whose schema rejects any Bedrock inference profile ID that is not India-geography.
- `packages/db`: Drizzle setup, `fina_owner` and `fina_app` roles, first migration (users) with a forced RLS policy, a `withUser()` transaction helper that runs `SET LOCAL app.user_id`, the RLS zero-rows test, local Postgres in docker compose.
- `apps/app`: Expo with Expo Router, tab layout, Tamagui theme, runs on iOS simulator, Android emulator and web.
- `packages/domain`: `Money` type in minor units with currency, formatting for `en-IN`, property tests.
- Terraform: VPC, ECS cluster, ALB, RDS, S3, CloudFront, Secrets Manager for staging.
- GitHub Actions: lint, typecheck, test on PR; build image and deploy to staging on merge.
- Start the long-lead items above.

Done when: a merged PR shows up on staging web within 15 minutes, and the Expo app on a phone calls the staging health endpoint.

### Sprint 2 — Auth, onboarding, India pack (4 Jan – 15 Jan)

Goal: a person can sign up and describe their finances.

- Better Auth: email OTP, Google, Sign in with Apple; secure token storage on mobile; session refresh.
- Consent records (terms, privacy, AI processing, analytics) captured at sign-up, with an 18+ confirmation; grievance contact shown in settings.
- Profile: country, currency, monthly income, dependants, fixed costs, risk appetite questions.
- Onboarding flow, 5–6 screens, resumable.
- `packages/jurisdictions/in`: currency, locale, Apr–Mar financial year, first `RULE_PARAM` seed (80C limit, new and old regime slabs, PPF, EPF rates) with source links.
- PostHog gated on consent.

Done when: sign-up to finished onboarding works on all three platforms and the profile is visible in the database with consent rows.

### Sprint 3 — Ledger and CSV import (18 Jan – 29 Jan)

Goal: a user's real money is in the app.

- Accounts (bank, card, cash, loan, wallet) and manual transactions.
- CSV/XLS import with templates for HDFC, ICICI, SBI, Axis and Kotak statements, plus a column-mapping screen for anything else.
- Duplicate detection by hash of date, amount and normalised description; import batches can be undone.
- Categorization v1: India category tree, rule engine, merchant dictionary (UPI handles, common merchants), user corrections saved as rules.
- Haiku-class fallback for uncategorized rows, batched in a worker job.
- Transactions list with search and filters.

Done when: importing three months of a real statement takes under a minute and at least 85% of rows land in the right category without manual edits.

### Sprint 4 — Budgets and calc engine (1 Feb – 12 Feb)

Goal: the deterministic math the agent will depend on.

- Calc engine in `packages/domain`: emergency fund target, savings projection with inflation, debt avalanche and snowball, loan EMI and prepayment, SIP/RD future value. Each function has property tests and worked examples checked by hand.
- Recurring detection: salary, subscriptions, EMIs.
- Budgets: monthly by category, suggested from the last three months, rollover option.
- Home dashboard: cash flow this month, spend by category, budget status, emergency fund progress.

Done when: every calc function has 100% branch coverage and the dashboard renders from real imported data.

### Sprint 5 — Agent v1 (15 Feb – 26 Feb)

Goal: a chat that answers questions about the user's own money, correctly.

- Provider abstraction on the Vercel AI SDK, Bedrock as default, model IDs in config.
- Orchestrator loop with step limit and timeouts; SSE endpoint that streams progress events and tool cards, then sends the answer text after it passes the output guard.
- Read tools: profile, accounts, transactions, spending summary, recurring, budget, goals.
- Calc tools wrapping the engine.
- Chat UI: streaming text, tool-result cards (tables, small charts), suggested prompts.
- Conversations and tool calls stored with model and prompt version.
- `evals/`: runner plus first 50 cases; fast subset in CI.

Done when: the 50 evals pass at 90% or better and no eval answer contains an amount absent from tool results.

### Sprint 6 — Agent v2: memory, knowledge, guardrails (1 Mar – 12 Mar)

Goal: the agent remembers the user, cites rules, and stays inside its limits.

- Long-term memory: `remember` tool, confirm card, memory settings screen (view, edit, delete), rolling conversation summary.
- Knowledge: India corpus of about 40 curated documents (tax regimes, 80C/80D, PPF, EPF, NPS, emergency funds, debt basics, RBI fraud guidance), chunked, embedded in pgvector, `search_knowledge` tool with citations.
- Guardrails: input scope classifier, injection checks on pasted text and transaction descriptions, product-advice output check, number grounding check on every number (amounts, percentages, durations, dates), crisis response, per-user quotas.
- Evals grow to 150 cases, including adversarial ones.

Done when: advice-boundary and grounding evals pass at 98% or better, and memory facts show up in later conversations.

### Sprint 7 — Goals, plans, nudges (15 Mar – 26 Mar)

Goal: the agent turns conversations into plans the user follows.

- Goals: create from templates or from `propose_goal`; progress tracking from ledger data.
- Plans: structured monthly steps with stored assumptions, versioned when re-planned.
- Nudges: weekly check-in, budget overrun, goal milestones, bill reminders; push via Expo Notifications and email via SES; quiet hours and per-type opt-out.
- Prepare the closed beta: Play closed-testing track, TestFlight external group, tester list, feedback form.

Done when: a test user can go from "I want an emergency fund" in chat to a saved plan with weekly nudges.

### Sprint 8 — Privacy, security, closed beta starts (29 Mar – 9 Apr)

Goal: safe to put in front of strangers. Closed test starts on day 1 of this sprint.

- Data export job and download link; account deletion pipeline with 30-day hard delete, verified by a test that counts rows across all tables.
- Audit log, RLS policies on all user tables, rate limits, WAF rules.
- Threat model written up; OWASP MASVS L1 and ASVS checklist pass; dependency and secret scanning in CI.
- Privacy policy, terms, in-app AI disclosure, DPDP and GDPR notices.
- DPDP breach-notification runbook (Data Protection Board and affected users), tested once on staging. Most DPDP Rules obligations apply from about May 2027, right after launch.
- Check that push payloads, Sentry events and PostHog events carry no financial data.
- Play closed test running with 12+ testers; TestFlight beta open.

Done when: checklists pass, and export and deletion are verified on staging.

### Sprint 9 — Beta fixes and polish (12 Apr – 23 Apr)

Goal: fix what testers find.

- Triage beta feedback and crashes; fix the top issues.
- Onboarding funnel review in PostHog; cut steps that lose people.
- Accessibility pass (screen readers, font scaling, contrast), dark mode, empty states.
- LLM cost controls: prompt caching, cheaper model for simple turns, cost per user dashboard.
- Production infra with Terraform, Multi-AZ RDS, alarms, on-call runbook, restore drill.
- Apply for Play production access once the 14-day test completes (~12 Apr).

Done when: crash-free sessions above 99.5% in beta and production environment ready.

### Sprint 10 — Store release (26 Apr – 7 May)

Goal: live in India on web, Play Store and App Store.

- Store listings, screenshots, privacy labels (Apple), data safety form (Google), content rating.
- Submit by 30 Apr to leave a week for review fixes.
- Web app on the production domain; status page.
- Launch checklist and a staged rollout on Play (10% → 50% → 100%).

Done when: the app is downloadable from both stores and the web app is public.

---

## v1.1 and EU track

### Sprint 11 — Account Aggregator integration (10 May – 21 May)

- Integrate with the chosen AA partner: consent request, fetch of bank statements, mapping into `ledger` through the import interface.
- Consent lifecycle (renew, revoke) and data retention limits tied to the AA consent.

### Sprint 12 — Connections UX and sync (24 May – 4 Jun)

- Linked accounts screen, background refresh jobs, conflict handling with CSV-imported data.
- Agent tools updated to note data freshness.

### Sprint 13 — Subscriptions (7 Jun – 18 Jun)

- Free and paid tiers decided with Deep; RevenueCat for App Store and Play billing, Razorpay for web in India.
- Quota limits tied to plan.

### Sprint 14 — EU cell and data residency (21 Jun – 2 Jul)

- Apply the Terraform module in eu-central-1; global directory service for region routing at sign-in.
- Bedrock EU endpoint; region-aware config throughout.

### Sprint 15 — First EU country pack and GDPR review (5 Jul – 16 Jul)

- One EU country first (Germany or Ireland **[A]**): currency, rules, corpus, disclaimers, translations if German.
- DPIA, records of processing, EU representative if needed, AI Act transparency review.

### Sprint 16 — EU beta and launch (19 Jul – 30 Jul)

- Closed beta in the EU store listings, fixes, public launch.
- PSD2 bank-data provider shortlisted for the following quarter.

## Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Apple organization enrolment or D-U-N-S delay | iOS launch slips | Start in Sprint 1; fall back to an individual account |
| Fewer than 12 committed Play testers | Production access delayed | Recruit 20 in January; keep the 14-day window inside Sprint 8 |
| Agent gives wrong numbers or product advice | Trust and regulatory exposure | Math only in tools, grounding check, eval gate in CI |
| LLM cost per user too high | Unsustainable free tier | Quotas, caching, smaller model for simple turns, cost dashboard in Sprint 9 |
| Indian bank CSV formats change | Import failures | Column-mapping fallback; template tests with sample files |
| AA partner onboarding slower than two sprints | v1.1 slips | Start conversations in February; CSV import keeps working meanwhile |
| Solo developer illness or holidays | Every sprint slips | Sprint 9 is a buffer in practice; cut polish before cutting guardrails |

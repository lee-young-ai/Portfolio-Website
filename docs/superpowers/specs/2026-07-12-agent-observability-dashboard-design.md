# Demo 03 — Agent Observability Dashboard — Design Spec

**Date:** 2026-07-12
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The user wants a third live demo for the portfolio, chosen deliberately to stretch their skillset toward LLMOps/agent-evaluation practice (an in-demand, currently underrepresented skill relative to their strong RPA + agentic-AI background) rather than duplicating what Demo 01 (RAG chat) or Demo 02 (IDP extraction) already show. The route reserved for "Demo 03" (`automation-blueprint`, currently a "Coming in Phase 2" placeholder, hidden from the home page since an earlier task) gets replaced with a genuinely different kind of demo: a live observability dashboard showing real production telemetry from the site's own two AI demos.

**Success criteria:** the dashboard reads real (not simulated) data from the site's own request handlers; it degrades gracefully at low traffic volume instead of looking broken; no individual user's IP or message content is ever exposed (aggregates only, over an already-hashed IP column); the home page's Live Demos section grows from 2 to 3 cards without reintroducing the layout-imbalance problems this project has hit (and fixed) twice before.

## 2. Scope

**In scope:**
- A new D1 migration adding `latency_ms` to both existing usage-log tables.
- Latency instrumentation in `agent-handler.ts` and `idp-handler.ts`.
- A new read-only aggregation API endpoint (`functions/api/observability.ts`).
- A new dashboard UI component and its wiring into the existing `/demos/[slug]` routing pattern, under a new slug (`agent-observability`, replacing `automation-blueprint`).
- Reworking `DemosSection.astro`'s home-page grid from 2 to 3 cards.

**Explicitly out of scope:**
- Any change to Demo 01/Demo 02's actual behavior, only their handlers gain a timing measurement around existing logic.
- Turnstile, rate-limiting, or a trial-limit cap on the new dashboard/API — it never calls a paid AI model, so it carries none of the cost risk those mechanisms exist to guard against.
- Historical data backfill / seeded data — real data only, per explicit decision.
- Exact chart types/visual design of the dashboard and the exact 3-card home-page layout — both get decided during implementation (using the `dataviz` and `ui-ux-pro-max` skills respectively), not locked down in this spec.

## 3. Design

### 3.1 Data instrumentation

New migration `migrations/0003_add_latency.sql`:

```sql
ALTER TABLE usage_log ADD COLUMN latency_ms INTEGER;
ALTER TABLE idp_usage_log ADD COLUMN latency_ms INTEGER;
```

Nullable (existing rows won't have it) rather than `NOT NULL DEFAULT 0` — a `0` would be indistinguishable from "actually fast," while `NULL` correctly reads as "measured before this feature existed" and can be excluded from average-latency aggregates.

`agent-handler.ts` and `idp-handler.ts` each record `const startedAt = Date.now()` at the top of `handleAgentRequest`/`handleIdpRequest`, and compute `Date.now() - startedAt` immediately before each existing `logUsage`/`logIdpUsage` call (there are multiple call sites per handler — rate-limited, guardrail-blocked, and success paths all already call these functions independently; each needs the elapsed time at that point, not a single end-of-function value, since the guardrail/rate-limit paths return early). `UsageLogEntry`/`IdpUsageLogEntry` interfaces in `db/usage-log.ts`/`db/idp-usage-log.ts` gain a `latencyMs: number` field, and the two `INSERT` statements gain the new column.

### 3.2 Aggregation API

`functions/api/observability.ts`, following the existing `functions/api/agent.ts` pattern (a Pages Function reading the `DB` D1 binding). Runs aggregate-only SQL — `COUNT`, `AVG`, `GROUP BY used_tool`, etc. — never selects `ip_hash` or any per-row identifying data into the response. Returns one JSON payload covering:

- Chat: total requests (all-time, last 7 days), average latency, guardrail-block rate, rate-limit-hit rate, tool-usage breakdown (the 4 real tool names: `get_project`, `list_skills`, `get_experience`, `get_contact`).
- IDP: total requests (all-time, last 7 days), average latency, average confidence, validation-pass rate, guardrail/rate-limit rates.
- A simple requests-per-day series (last 14 days) for both demos, for a trend chart.

No auth, no Turnstile, no rate-limiting on this endpoint (see 2, out of scope) — D1 reads on the free tier are cheap and this endpoint doesn't touch Workers AI at all.

### 3.3 Dashboard UI

New `src/components/ObservabilityDashboard.astro`, structurally analogous to how `IdpUploadPanel.astro`/`IdpResultPanel.astro` are dedicated components rather than inline markup in `[slug].astro`. Wired into `src/pages/demos/[slug].astro`'s existing `getStaticPaths()` demos map under a new `agent-observability` entry (replacing the `automation-blueprint` entry — the old placeholder slug goes away since the concept it described no longer exists).

Content, at minimum: headline stat tiles (total requests, average latency, guardrail-block rate), a requests-per-day trend, a tool-usage breakdown, and an IDP confidence/validation summary. Every stat/chart must have an explicit low-data state (e.g., "Not enough data yet — check back after a few more visitors try the demos") rather than rendering an empty or misleading chart when real traffic is thin. Copy frames this honestly as live telemetry from the site the visitor is currently on, not a canned dashboard mockup.

Exact chart types, stat-tile visual treatment, and copy get decided during implementation using the `dataviz` skill for chart design and `ui-ux-pro-max` for panel/layout polish.

### 3.4 Home page

`DemosSection.astro` grows from its current 2 equal cards to 3. Given this section has already gone through two rounds of layout-balance fixes this session (equal-prominence redesign, then a text-overflow/centering fix), the 3-card version gets a short, focused mockup/visual-verification pass as its own step during implementation — not finalized here. The new card follows the same `card feature reveal` structure as the other two (badge, title, description, a preview widget, CTA), with a preview showing a miniature version of the dashboard's headline stat (e.g., total requests + avg latency), consistent with how Demo 02's home-page preview mirrors its real UI.

## 4. Testing

- TDD for the handler instrumentation (Task-level): tests asserting `latency_ms` is written on every `logUsage`/`logIdpUsage` call site, including the early-return rate-limited/guardrail-blocked paths, not just the success path.
- `npm run build` / `npm test` regression checks throughout, consistent with every other feature this session.
- The aggregation endpoint gets its own unit tests (mocked D1) asserting the SQL shape and response structure, plus a check that no per-row/identifying field ever appears in the response.
- Manual/visual: screenshot the dashboard and the updated 3-card home page at 1280/820/375px; a live low-traffic-state check (the dashboard must look intentional, not broken, at low N); a live check that the dashboard reflects a real new request (make one real chat/IDP request, confirm the dashboard's numbers move).

## 5. Out of scope / explicitly deferred

- Historical data backfill.
- Any auth/rate-limiting on the read-only dashboard endpoint.
- Cost/token tracking (Workers AI's streaming responses don't reliably expose token-usage stats; latency is the metric this phase commits to).
- Exact visual design of both the dashboard and the 3-card home-page layout — deferred to implementation-time design passes using `dataviz`/`ui-ux-pro-max`.

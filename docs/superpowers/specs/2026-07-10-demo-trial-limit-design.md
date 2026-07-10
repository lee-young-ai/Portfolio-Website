# Demo Trial-Limit ("3 Free Tries") — Design Spec

**Date:** 2026-07-10
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

Both live AI demos (`ask-my-agent` chat, `idp` document extraction) currently allow a generous number of requests per visitor per day (30 and 20 respectively), resetting every 24 hours. Cloudflare's Free Workers plan already guarantees the site can never incur a charge — Workers AI, D1, Vectorize, and KV all simply refuse further requests once their free daily quota is exhausted, with no billing at all on Free plan. The remaining goal is not cost prevention (already structurally guaranteed) but two things: (1) reducing how much of the shared account-wide daily AI quota any single visitor can consume, and (2) turning the demo into a deliberate product experience — a limited free trial that ends with a clear, on-brand invitation to contact the owner, rather than a technical rate-limit error.

**Success criteria:** each visitor gets exactly 3 tries per demo, ever (not resetting daily); on the try that would exceed the limit, they see a polished "trial ended" screen with a clear call to action to get in touch, not a generic error message.

## 2. Scope

**In scope:**
- `src/server/ratelimit.ts` — replace the per-IP daily bucket with a persistent (non-expiring) per-IP lifetime counter; keep the existing per-minute burst check unchanged.
- `src/server/agent-handler.ts`, `src/server/idp-handler.ts` — swap `RATE_LIMIT_PER_DAY` (30, 20) for a lifetime limit of `3` each; distinguish "lifetime limit reached" from "per-minute burst" in the response so the frontend can show the right UI for each.
- `src/scripts/agent-chat.ts`, `src/scripts/idp-demo.ts` — detect the "lifetime limit reached" signal and render a full-panel takeover card instead of the normal inline error message.
- `src/pages/demos/[slug].astro` — markup + styles for the takeover card (both demos, since both live in this shared file already).
- Associated test files: `src/server/ratelimit.test.ts`, `src/server/agent-handler.test.ts`, `src/server/idp-handler.test.ts`, `tests/e2e/agent-chat.spec.ts`, `tests/e2e/idp-demo.spec.ts`.

**Explicitly out of scope (considered during brainstorming, deliberately deferred):**
- No browser cookie as a secondary identity signal — IP-only, server is the single source of truth, avoids cookie/server disagreement bugs.
- No global cross-visitor daily circuit breaker — the lifetime-3 cap already bounds any single visitor to at most 6 total requests ever (3 per demo), which combined with the Free plan's built-in $0-cost guarantee makes a global cap a "nice to have later," not a requirement of this spec.
- No real authentication/login system — IP-based identification is an intentional, proportionate trade-off (documented limitation: shared IPs share a budget; a visitor can get a fresh 3 tries by switching networks — acceptable, since the goal is reducing casual repeat use and creating a lead-gen moment, not stopping a determined bypass).

## 3. Design

### 3.1 Lifetime counter mechanism

`src/server/ratelimit.ts` currently has a day-bucket key (`rate:day:${ip}:${Math.floor(now / 86_400_000)}`) written with a ~25-hour TTL, so it naturally resets daily. Replace this with a lifetime key with **no TTL** (`rate:lifetime:${ip}`, or `rate:lifetime:idp:${ip}` for the IDP demo, reusing the existing `idp:${ip}` prefixing convention that already keeps the two demos' counters separate) — a KV entry written without an `expirationTtl` persists indefinitely. The existing minute-bucket burst check (`rate:min:${ip}:...`, still time-windowed) is unchanged and stays as a separate, complementary guard against rapid automated hammering within someone's remaining tries.

The existing `incrementAndCheck` helper already has the right behavior for a hard cap: once the stored count reaches the limit, it returns `false` without incrementing further — so repeated attempts after the 3rd don't cause unbounded counter growth or need any special-casing.

### 3.2 Limit values

- `ask-my-agent`: 3 lifetime tries per IP (was 30/day).
- `idp`: 3 lifetime tries per IP (was 20/day). Independent counter from the chat demo, per the earlier decision that the two demos have separate budgets.

A "try" is consumed at the same point the existing rate-limit check already runs — before the guardrail check and before the actual Workers AI call. This matches current behavior (a guardrail-blocked request already consumes a rate-limit slot today) and isn't changed by this spec.

### 3.3 Distinguishing "lifetime limit reached" from other failures

Today, `checkRateLimit` returns a single boolean, and any rejection produces the same generic 429 "Rate limit reached — try again shortly" message. The frontend needs to tell the difference between "you're sending messages too fast, slow down" (minute burst — should stay a normal inline error, unchanged) and "you've used all 3 tries, ever" (should trigger the full takeover card). The rate-limit check function changes to report which specific check failed (minute burst vs. lifetime), and the server's JSON error response includes an explicit flag (e.g. `{ "error": "...", "limitReached": true }`) only in the lifetime-exhausted case. The minute-burst case keeps today's plain error response shape, unchanged.

### 3.4 The takeover card (Option B from brainstorming)

When the client detects `limitReached: true`, it replaces the entire panel body — for the chat demo, the whole message thread *and* the composer; for the IDP demo, the whole upload/result area — with a centered card:

- Icon: a checkmark badge, reusing the site's existing gradient-icon-badge visual language (coral→amber gradient background, matching `.avatar`/`.send` elsewhere in `[slug].astro`).
- Headline: "Thanks for trying it out!"
- Subcopy, per demo:
  - Chat: "You've used all 3 free chats with my Finance AI Agent. Interested in something like this for your team?"
  - IDP: "You've used all 3 free document extractions. Interested in something like this for your team?"
- CTA button: "Let's talk →", linking to `mailto:lee_young@live.com?subject=Interested in your AI demo` (pre-filled subject line, matching the "real product" polish requested — reuses `SITE.email` from `src/site.ts`, doesn't hardcode the address a second time).

This is a deliberate trade-off, noted explicitly: the takeover replaces the visible proof of the visitor's 3 successful prior interactions. This was chosen over the alternative (an inline card that preserves history) because it reads as a more decisive, intentional "trial ended" moment — closer to how real SaaS products present a used-up trial.

Detection is reactive, not proactive: since both demo pages are fully static (Astro static output, no server-side personalization at page-render time), there is no way to know a visitor is already at their limit until they actually try. A returning visitor who already used all 3 tries sees the normal empty/upload state on page load, and the takeover card appears the moment they attempt their next interaction and the server responds with `limitReached: true`. This avoids adding a new "check my remaining tries" endpoint that no other part of the site currently needs. Once shown, the takeover persists for the rest of that page view (no way to "undo" it client-side without reloading); reloading the page returns to the normal empty state, and the very next attempt will show the takeover again.

### 3.5 Removing the old daily limits

`RATE_LIMIT_PER_DAY = 30` (agent-handler.ts) and `RATE_LIMIT_PER_DAY = 20` (idp-handler.ts) are removed entirely, replaced by a single new constant each (e.g. `LIFETIME_LIMIT = 3`). The per-minute constants (`RATE_LIMIT_PER_MINUTE = 5` and `= 3`) are unchanged.

## 4. Testing

- `ratelimit.test.ts`: cover the new lifetime-key behavior (persists across simulated day boundaries, unlike the old day-bucket test cases which specifically tested daily reset — those tests get replaced, not extended, since the reset behavior no longer exists) and confirm the minute-burst check still works independently.
- `agent-handler.test.ts` / `idp-handler.test.ts`: cover that the 4th request from the same IP returns `limitReached: true`, and that the first 3 do not.
- `tests/e2e/agent-chat.spec.ts` / `tests/e2e/idp-demo.spec.ts`: add a test that mocks 4 consecutive requests from the same session and asserts the takeover card appears (with the correct demo-specific copy) only after the 4th.
- Manual/visual check: screenshot the takeover card on both demos to confirm the icon, copy, and mailto link render correctly and match the site's design tokens.

## 5. Out of scope / explicitly deferred

- Browser cookie as a secondary signal.
- Global cross-visitor daily circuit breaker.
- Any real login/authentication system.
- A way for the site owner to manually reset a specific visitor's lifetime count (if ever needed, this would be a direct KV delete via `wrangler kv key delete`, not a feature to build).

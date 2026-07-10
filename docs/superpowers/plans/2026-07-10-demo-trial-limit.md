# Demo Trial-Limit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current per-IP daily limits (30/day chat, 20/day extraction) with persistent, non-resetting per-IP lifetime limits of 3 tries per demo, and show a polished "trial ended" takeover card with a mailto CTA once a visitor's 3 tries are used up, instead of a generic rate-limit error.

**Architecture:** Task 1 changes the backend rate-limiting mechanism (a new lifetime KV counter alongside the existing per-minute burst counter) and both API handlers, producing a `limitReached: true` field in the JSON error response when the lifetime cap is hit. Task 2 consumes that signal on the frontend: a new shared Astro component renders the takeover card (hidden by default) on both demo pages, and both client scripts detect `limitReached` and swap it in.

**Tech Stack:** Cloudflare Workers KV (existing binding, no new dependencies), Astro 5, vanilla TS client scripts, Vitest, Playwright.

## Global Constraints

- No new dependencies, no D1 schema changes — the existing `rateLimited: true` flag in `usage_log`/`idp_usage_log` is reused for both the per-minute-burst case and the lifetime-reached case; they aren't distinguished at the DB layer, only in the API response.
- IP-based identification only — no cookies, no login. Reuses the exact `CF-Connecting-IP` extraction already in both handlers.
- Lifetime limit: exactly `3` for `ask-my-agent`, exactly `3` for `idp` — independent counters (the `idp:${ip}` key-prefixing convention that already keeps the two demos' rate limits separate must be preserved for the lifetime counter too).
- The existing per-minute burst limits (5/min chat, 3/min extraction) are unchanged — only the *daily* limit becomes a *lifetime* limit.
- Takeover card copy (exact wording, do not paraphrase):
  - Headline (both demos): "Thanks for trying it out!"
  - Chat subcopy: "You've used all 3 free chats with my Finance AI Agent. Interested in something like this for your team?"
  - IDP subcopy: "You've used all 3 free document extractions. Interested in something like this for your team?"
  - CTA button text: "Let's talk →", linking to `mailto:` the site's real email (`SITE.email` from `src/site.ts`, not hardcoded) with a pre-filled subject `Interested in your AI demo`.
- **Critical CSS gotcha (must apply correctly, not just copy-paste):** an element's `hidden` attribute is silently defeated if an unconditional (non-`[hidden]`-qualified) author CSS rule sets `display` on that same element — a prior bug in this exact codebase (Demo 01's `.verify-badge`, and again in Demo 02's `.summary`) was caused by exactly this. Before toggling `.hidden` on any element in this task, check whether its CSS rule sets an unconditional `display:` value; if so, add an explicit `.selector[hidden]{display:none}` override. If not (the element only has `display:block` by default), no override is needed — do not add one reflexively where it isn't required.

---

### Task 1: Backend — lifetime limit + `limitReached` signal

**Files:**
- Modify: `src/server/ratelimit.ts`
- Modify: `src/server/agent-handler.ts`
- Modify: `src/server/idp-handler.ts`
- Test: `src/server/ratelimit.test.ts`
- Test: `src/server/agent-handler.test.ts`
- Test: `src/server/idp-handler.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces (consumed by Task 2, which never touches these files directly — Task 2 only reads the JSON response shape):
  - `checkUsageLimit(kv: KvBinding, ip: string, now: number, perMinuteLimit: number, lifetimeLimit: number): Promise<'ok' | 'minute-limited' | 'lifetime-limited'>` — exported from `src/server/ratelimit.ts`, replaces `checkRateLimit`.
  - `lifetimeKey(ip: string): string` — exported from `src/server/ratelimit.ts`, replaces `dayBucketKey`.
  - Both `/api/agent` and `/api/idp-extract` return, on the lifetime-exhausted path, HTTP 429 with JSON body `{ "error": string, "limitReached": true }`. On the minute-burst path, they return HTTP 429 with the existing plain `{ "error": string }` shape (no `limitReached` field) — Task 2's frontend code checks specifically for `limitReached === true` to decide whether to show the takeover card.

- [ ] **Step 1: Rewrite `src/server/ratelimit.ts`**

Replace the entire file content:

```ts
import type { KvBinding } from './types';

export function minuteBucketKey(ip: string, now: number): string {
  return `rate:min:${ip}:${Math.floor(now / 60_000)}`;
}

export function lifetimeKey(ip: string): string {
  return `rate:lifetime:${ip}`;
}

async function incrementAndCheck(kv: KvBinding, key: string, limit: number, ttlSeconds?: number): Promise<boolean> {
  const current = parseInt((await kv.get(key)) ?? '0', 10);
  if (current >= limit) return false;
  await kv.put(key, String(current + 1), ttlSeconds ? { expirationTtl: ttlSeconds } : undefined);
  return true;
}

export type UsageLimitResult = 'ok' | 'minute-limited' | 'lifetime-limited';

export async function checkUsageLimit(
  kv: KvBinding,
  ip: string,
  now: number,
  perMinuteLimit: number,
  lifetimeLimit: number
): Promise<UsageLimitResult> {
  const minuteOk = await incrementAndCheck(kv, minuteBucketKey(ip, now), perMinuteLimit, 120);
  if (!minuteOk) return 'minute-limited';
  const lifetimeOk = await incrementAndCheck(kv, lifetimeKey(ip), lifetimeLimit);
  return lifetimeOk ? 'ok' : 'lifetime-limited';
}
```

`dayBucketKey` and `checkRateLimit` no longer exist after this change — Steps 3 and 4 below update both call sites, and Step 2 updates the test file that referenced the old names.

- [ ] **Step 2: Rewrite `src/server/ratelimit.test.ts`**

Replace the entire file content:

```ts
import { describe, it, expect } from 'vitest';
import { minuteBucketKey, lifetimeKey, checkUsageLimit } from './ratelimit';
import type { KvBinding } from './types';

function makeFakeKv(initial: Record<string, string> = {}): KvBinding {
  const store = new Map(Object.entries(initial));
  return {
    async get(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

describe('bucket keys', () => {
  it('minuteBucketKey groups timestamps within the same minute', () => {
    const a = minuteBucketKey('1.2.3.4', 1_700_000_000_000);
    const b = minuteBucketKey('1.2.3.4', 1_700_000_000_500);
    const c = minuteBucketKey('1.2.3.4', 1_700_000_060_000);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('lifetimeKey is stable for a given IP regardless of time', () => {
    const a = lifetimeKey('1.2.3.4');
    const b = lifetimeKey('1.2.3.4');
    expect(a).toBe(b);
    expect(lifetimeKey('5.6.7.8')).not.toBe(a);
  });
});

describe('checkUsageLimit', () => {
  it('allows requests under both limits and increments counters', async () => {
    const kv = makeFakeKv();
    const result = await checkUsageLimit(kv, '1.2.3.4', 1_700_000_000_000, 5, 3);
    expect(result).toBe('ok');
  });

  it('returns minute-limited once the per-minute limit is reached, without touching the lifetime counter', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const result = await checkUsageLimit(kv, '1.2.3.4', now, 5, 3);
    expect(result).toBe('minute-limited');
    expect(await kv.get(lifetimeKey('1.2.3.4'))).toBeNull();
  });

  it('returns lifetime-limited once the lifetime limit is reached even if under the per-minute limit', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [lifetimeKey('1.2.3.4')]: '3' });
    const result = await checkUsageLimit(kv, '1.2.3.4', now, 5, 3);
    expect(result).toBe('lifetime-limited');
  });

  it('the lifetime limit does NOT reset when a full day passes, unlike the old daily bucket', async () => {
    const kv = makeFakeKv({ [lifetimeKey('1.2.3.4')]: '3' });
    const dayLater = 1_700_000_000_000 + 86_400_000 * 2;
    const result = await checkUsageLimit(kv, '1.2.3.4', dayLater, 5, 3);
    expect(result).toBe('lifetime-limited');
  });

  it('allows exactly the lifetime limit of uses, then blocks the next one', async () => {
    const kv = makeFakeKv();
    const now = 1_700_000_000_000;
    // Use a huge per-minute limit so only the lifetime limit is exercised in this test.
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await checkUsageLimit(kv, '1.2.3.4', now + i, 1000, 3));
    }
    expect(results).toEqual(['ok', 'ok', 'ok', 'lifetime-limited']);
  });

  it('tracks different IPs independently', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const result = await checkUsageLimit(kv, '5.6.7.8', now, 5, 3);
    expect(result).toBe('ok');
  });
});
```

- [ ] **Step 3: Update `src/server/agent-handler.ts`**

Change the import (line 3):
```ts
import { checkRateLimit } from './ratelimit';
```
to:
```ts
import { checkUsageLimit } from './ratelimit';
```

Change the constant (line 31):
```ts
const RATE_LIMIT_PER_DAY = 30;
```
to:
```ts
const LIFETIME_LIMIT = 3;
```

Change the `jsonError` helper (lines 34-36) to accept an optional extra-fields object:
```ts
function jsonError(status: number, error: string, extra?: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'Content-Type': 'application/json' } });
}
```

Change the rate-limit check block (lines 62-69):
```ts
  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: true, guardrailBlocked: false })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }
```
to:
```ts
  const usageResult = await checkUsageLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, LIFETIME_LIMIT);
  if (usageResult !== 'ok') {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: true, guardrailBlocked: false })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    if (usageResult === 'lifetime-limited') {
      return jsonError(429, "You've used all 3 free tries for this demo.", { limitReached: true });
    }
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }
```

- [ ] **Step 4: Update `src/server/idp-handler.ts`**

Change the import (line 2):
```ts
import { checkRateLimit } from './ratelimit';
```
to:
```ts
import { checkUsageLimit } from './ratelimit';
```

Change the constant (line 27):
```ts
const RATE_LIMIT_PER_DAY = 20;
```
to:
```ts
const LIFETIME_LIMIT = 3;
```

Change the `jsonError` helper (lines 31-33) to accept an optional extra-fields object — identical change to Step 3's `agent-handler.ts` edit:
```ts
function jsonError(status: number, error: string, extra?: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error, ...extra }), { status, headers: { 'Content-Type': 'application/json' } });
}
```

Change the rate-limit check block (lines 76-84 — keep the existing comment above it about key-namespacing unchanged, it's still accurate):
```ts
  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, `idp:${ip}`, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(
      logIdpUsage(env.DB, {
        ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: true, guardrailBlocked: false,
      }).catch((e) => console.error('idp-extract: usage log write failed', errorMessage(e)))
    );
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }
```
to:
```ts
  const usageResult = await checkUsageLimit(env.RATE_LIMIT_KV, `idp:${ip}`, now, RATE_LIMIT_PER_MINUTE, LIFETIME_LIMIT);
  if (usageResult !== 'ok') {
    waitUntil(
      logIdpUsage(env.DB, {
        ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: true, guardrailBlocked: false,
      }).catch((e) => console.error('idp-extract: usage log write failed', errorMessage(e)))
    );
    if (usageResult === 'lifetime-limited') {
      return jsonError(429, "You've used all 3 free tries for this demo.", { limitReached: true });
    }
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }
```

- [ ] **Step 5: Update `src/server/agent-handler.test.ts`**

The existing test `'returns 429 when rate limited, and logs it via waitUntil'` (around line 84) uses `makeEnv({ rateLimitOk: false })`, whose `RATE_LIMIT_KV.get` mock returns `'999'` for *any* key when `rateLimitOk` is false — this will now trip the minute-burst check first (since it's checked before the lifetime check), which is still a valid, unchanged code path. Leave that test as-is; it still passes and still correctly covers the minute-burst 429 case.

Add a new test right after it, exercising the lifetime-limited path specifically (needs a KV mock that returns the limit value only for the lifetime key, not the minute key, so the minute check passes and the lifetime check is what fails):

```ts
  it('returns limitReached: true in the JSON body once the lifetime limit is hit (not just a plain rate-limit message)', async () => {
    const { env } = makeEnv();
    // Pre-seed the KV so the *lifetime* counter is already at its limit (3),
    // while leaving the per-minute counter untouched so only the lifetime
    // check is what fails.
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => (key.startsWith('rate:lifetime:') ? '3' : (kvStore.get(key) ?? null))),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const res = await handleAgentRequest(makeRequest({ message: 'Hi', turnstileToken: 't' }), env, content, vi.fn());
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json).toEqual({ error: "You've used all 3 free tries for this demo.", limitReached: true });
  });
```

- [ ] **Step 6: Update `src/server/idp-handler.test.ts`**

Same reasoning as Step 5 — the existing `'returns 429 when rate limited, and logs it via waitUntil'` test still passes unchanged (covers the minute-burst path). Add a new test right after it:

```ts
  it('returns limitReached: true in the JSON body once the lifetime limit is hit (not just a plain rate-limit message)', async () => {
    const { env } = makeEnv();
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => (key.startsWith('rate:lifetime:') ? '3' : (kvStore.get(key) ?? null))),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json).toEqual({ error: "You've used all 3 free tries for this demo.", limitReached: true });
  });
```

- [ ] **Step 7: Run the full verification suite**

Run:
```bash
npm test
```
Expected: all unit tests pass (103 — 101 existing + 2 new from Steps 5-6).

- [ ] **Step 8: Commit**

```bash
git add src/server/ratelimit.ts src/server/ratelimit.test.ts src/server/agent-handler.ts src/server/agent-handler.test.ts src/server/idp-handler.ts src/server/idp-handler.test.ts
git commit -m "feat: replace daily rate limits with persistent 3-try lifetime limits

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

### Task 2: Frontend — takeover card

**Files:**
- Create: `src/components/DemoLimitReached.astro`
- Modify: `src/pages/demos/[slug].astro`
- Modify: `src/scripts/agent-chat.ts`
- Modify: `src/scripts/idp-demo.ts`
- Test: `tests/e2e/agent-chat.spec.ts`
- Test: `tests/e2e/idp-demo.spec.ts`

**Interfaces:**
- Consumes: both API endpoints return `{ error: string, limitReached: true }` (429) when a visitor's lifetime limit is hit, per Task 1.
- Produces: nothing consumed by other tasks — this is the last task.

- [ ] **Step 1: Create `src/components/DemoLimitReached.astro`**

```astro
---
import { SITE } from '../site.ts';
interface Props { id: string; message: string; }
const { id, message } = Astro.props;
const mailto = `mailto:${SITE.email}?subject=${encodeURIComponent('Interested in your AI demo')}`;
---
<div id={id} class="limit-reached" hidden>
  <div class="limit-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="22" height="22"><path d="M20 6L9 17l-5-5"></path></svg>
  </div>
  <div class="limit-title">Thanks for trying it out!</div>
  <p class="limit-sub">{message}</p>
  <a class="btn btn-primary" href={mailto}>Let's talk →</a>
</div>
<style>
  .limit-reached{text-align:center;background:var(--card);border:1px solid var(--border);border-radius:20px;padding:36px 24px;margin:24px 0;box-shadow:0 10px 26px rgba(60,45,30,.08)}
  .limit-icon{width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,var(--coral),var(--amber));display:flex;align-items:center;justify-content:center;color:var(--card);margin:0 auto 14px}
  .limit-title{font-family:var(--font-head);font-weight:700;font-size:16px;margin-bottom:8px}
  .limit-sub{color:var(--muted);font-size:13px;max-width:38ch;margin:0 auto 18px;line-height:1.5}
</style>
```

Note: this component does **not** need a `.limit-reached[hidden]{display:none}` override — none of its rules set an unconditional `display` on the root `.limit-reached` element (it stays the default `display:block`, which the browser's native `[hidden]` rule already handles correctly). This was verified, not assumed — see the Global Constraints note on this exact bug class. `.limit-icon` sets `display:flex`, but that element is never itself toggled via `hidden` — only its ancestor is — so it needs no override of its own.

The `class="btn btn-primary"` on the CTA reuses the site's existing global button styles (`src/styles/global.css`) — do not invent new button CSS here.

- [ ] **Step 2: Wire `DemoLimitReached` into `src/pages/demos/[slug].astro`**

Add the import. Current lines 1-9:
```astro
---
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';
import AgentFlowTrace from '../../components/AgentFlowTrace.astro';
import IdpFlowTrace from '../../components/IdpFlowTrace.astro';
import IdpUploadPanel from '../../components/IdpUploadPanel.astro';
import IdpResultPanel from '../../components/IdpResultPanel.astro';
import { SITE } from '../../site.ts';
```
Add one line, becoming:
```astro
---
import Base from '../../layouts/Base.astro';
import Nav from '../../components/Nav.astro';
import Footer from '../../components/Footer.astro';
import AgentFlowTrace from '../../components/AgentFlowTrace.astro';
import IdpFlowTrace from '../../components/IdpFlowTrace.astro';
import IdpUploadPanel from '../../components/IdpUploadPanel.astro';
import IdpResultPanel from '../../components/IdpResultPanel.astro';
import DemoLimitReached from '../../components/DemoLimitReached.astro';
import { SITE } from '../../site.ts';
```

Render it for the IDP demo. Current lines 50-60:
```astro
    {slug === 'idp' && (
      <>
        <IdpUploadPanel />
        <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onIdpTurnstileVerified"></div>
        <span id="idp-verify-badge" class="verify-badge mono" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
          Verified
        </span>
        <IdpResultPanel />
      </>
    )}
```
Add `<DemoLimitReached />` right after `<IdpResultPanel />`:
```astro
    {slug === 'idp' && (
      <>
        <IdpUploadPanel />
        <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onIdpTurnstileVerified"></div>
        <span id="idp-verify-badge" class="verify-badge mono" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
          Verified
        </span>
        <IdpResultPanel />
        <DemoLimitReached id="idp-limit-reached" message="You've used all 3 free document extractions. Interested in something like this for your team?" />
      </>
    )}
```

Render it for the chat demo, inside `#chat-widget` right after the closing `</form>` tag. Current lines 83-92:
```astro
        <form id="chat-form" class="chat-form">
          <input id="chat-input" type="text" placeholder="Ask about my experience or projects…" autocomplete="off" required />
          <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onTurnstileVerified"></div>
          <span id="verify-badge" class="verify-badge mono" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
            Verified
          </span>
          <button type="submit" class="send" aria-label="Send message">→</button>
        </form>
      </div>
    )}
```
Add `<DemoLimitReached />` right after `</form>`, still inside `.chatcard`:
```astro
        <form id="chat-form" class="chat-form">
          <input id="chat-input" type="text" placeholder="Ask about my experience or projects…" autocomplete="off" required />
          <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onTurnstileVerified"></div>
          <span id="verify-badge" class="verify-badge mono" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
            Verified
          </span>
          <button type="submit" class="send" aria-label="Send message">→</button>
        </form>
        <DemoLimitReached id="chat-limit-reached" message="You've used all 3 free chats with my Finance AI Agent. Interested in something like this for your team?" />
      </div>
    )}
```

- [ ] **Step 3: Add the required `[hidden]` CSS overrides in `src/pages/demos/[slug].astro`**

This is the critical step per the Global Constraints CSS gotcha. `#chat-messages` and `#chat-form` are about to be toggled via `.hidden` for the very first time in Task 2's Step 4 below (Task 1's chat script never hid them before). Both currently have unconditional `display:flex` rules:

Current (around line 132):
```css
  .chat-messages{min-height:560px;max-height:560px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:18px;background:var(--bg2)}
```
Add an override immediately after it:
```css
  .chat-messages{min-height:560px;max-height:560px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:18px;background:var(--bg2)}
  .chat-messages[hidden]{display:none}
```

Current (around line 162):
```css
  .chat-form{display:flex;gap:8px;align-items:center;padding:14px 16px;border-top:1px solid var(--border);background:var(--card)}
```
Add an override immediately after it:
```css
  .chat-form{display:flex;gap:8px;align-items:center;padding:14px 16px;border-top:1px solid var(--border);background:var(--card)}
  .chat-form[hidden]{display:none}
```

Without these two lines, clicking the takeover trigger would show the "Thanks for trying it out!" card while the old message thread and composer stay fully visible right above it — the exact bug class documented in the Global Constraints.

(`#idp-upload` and `#idp-result` do not need equivalent overrides — checked in `IdpUploadPanel.astro`'s `.upload{margin:24px 0}` and `IdpResultPanel.astro`'s `.result{margin:24px 0}` rules, neither sets an unconditional `display`, so the browser's native `[hidden]` behavior already works for them.)

- [ ] **Step 4: Add `showLimitReached()` to `src/scripts/agent-chat.ts`**

Add this new function after `appendMessage` (after line 45, before `async function sendMessage`):

```ts
function showLimitReached() {
  const messages = document.getElementById('chat-messages');
  const form = document.getElementById('chat-form');
  const takeover = document.getElementById('chat-limit-reached');
  if (messages) messages.hidden = true;
  if (form) form.hidden = true;
  if (takeover) takeover.hidden = false;
}
```

Change the error branch inside `sendMessage()`. Current (lines 57-61):
```ts
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    assistantBubble.textContent = (err as { error?: string }).error ?? 'Something went wrong. Please try again.';
    return;
  }
```
to:
```ts
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    const errObj = err as { error?: string; limitReached?: boolean };
    if (errObj.limitReached) {
      showLimitReached();
      return;
    }
    assistantBubble.textContent = errObj.error ?? 'Something went wrong. Please try again.';
    return;
  }
```

- [ ] **Step 5: Add `showLimitReached()` to `src/scripts/idp-demo.ts`**

Add this new function after `showResultError` (after line 121, before `function handleField`):

```ts
function showLimitReached() {
  const upload = document.getElementById('idp-upload');
  const result = document.getElementById('idp-result');
  const resultError = document.getElementById('idp-result-error');
  const takeover = document.getElementById('idp-limit-reached');
  if (upload) upload.hidden = true;
  if (result) result.hidden = true;
  if (resultError) resultError.hidden = true;
  if (takeover) takeover.hidden = false;
}
```

Change the error branch inside `startExtraction()`. Current (lines 178-182):
```ts
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    showResultError((err as { error?: string }).error ?? 'Something went wrong. Please try again.');
    return;
  }
```
to:
```ts
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    const errObj = err as { error?: string; limitReached?: boolean };
    if (errObj.limitReached) {
      showLimitReached();
      return;
    }
    showResultError(errObj.error ?? 'Something went wrong. Please try again.');
    return;
  }
```

- [ ] **Step 6: Add an e2e test to `tests/e2e/agent-chat.spec.ts`**

The file already imports `test, expect` from `@playwright/test` at the top — do not add a duplicate import. Add this test:

```ts
test('shows the trial-ended takeover card instead of a plain error when the lifetime limit is hit', async ({ page }) => {
  await page.route('**/api/agent', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({ error: "You've used all 3 free tries for this demo.", limitReached: true }),
    })
  );

  await page.goto('/demos/ask-my-agent');
  await page.fill('#chat-input', 'One more question');
  await page.click('#chat-form button[type="submit"]');

  await expect(page.locator('#chat-limit-reached')).toBeVisible();
  await expect(page.locator('#chat-limit-reached')).toContainText('Thanks for trying it out!');
  await expect(page.locator('#chat-limit-reached')).toContainText('Finance AI Agent');
  await expect(page.locator('#chat-messages')).toBeHidden();
  await expect(page.locator('#chat-form')).toBeHidden();
});
```

- [ ] **Step 7: Add an e2e test to `tests/e2e/idp-demo.spec.ts`**

The file already imports `test, expect` from `@playwright/test` at the top. Add this test:

```ts
test('shows the trial-ended takeover card instead of a plain error when the lifetime limit is hit', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({ error: "You've used all 3 free tries for this demo.", limitReached: true }),
    })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-limit-reached')).toBeVisible();
  await expect(page.locator('#idp-limit-reached')).toContainText('Thanks for trying it out!');
  await expect(page.locator('#idp-limit-reached')).toContainText('document extractions');
  await expect(page.locator('#idp-upload')).toBeHidden();
});
```

- [ ] **Step 8: Run the full verification suite**

Run in order:
```bash
npm test
npm run build
npx playwright test
```
Expected: all unit tests pass (103, unchanged from Task 1), build succeeds (9 pages), and all e2e tests pass (should be 22 — the existing 20 plus the 2 new ones from Steps 6-7).

Note: `npm run check` is known to be broken in this environment independent of this change (JS heap OOM from `pdfjs-dist`'s type definitions) — do not run it as a gate for this task.

- [ ] **Step 9: Visual sanity check**

Start a local preview and, on `/demos/ask-my-agent`, use a `page.route` mock (or browser devtools network override) to simulate a `limitReached: true` response, then confirm:
- The message thread and composer are both gone.
- The takeover card shows the checkmark icon, "Thanks for trying it out!", the chat-specific subcopy, and a "Let's talk →" button.
- Clicking "Let's talk →" opens a mailto link to the real site email with a pre-filled subject.

Repeat the same check on `/demos/idp`, confirming the upload panel and any result panel are gone, replaced by the takeover card with the extraction-specific subcopy.

- [ ] **Step 10: Commit**

```bash
git add src/components/DemoLimitReached.astro "src/pages/demos/[slug].astro" src/scripts/agent-chat.ts src/scripts/idp-demo.ts tests/e2e/agent-chat.spec.ts tests/e2e/idp-demo.spec.ts
git commit -m "feat: show a trial-ended takeover card when a visitor's lifetime demo limit is hit

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

# IDP Sample Images + Site-wide Server Logging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 3 broken 1×1-pixel IDP sample-image placeholders with real, verified-extractable invoice/delivery-order images, and close the site-wide gap where real server-side failures (in `functions/` and the `src/server/` code they call) were silently swallowed instead of logged.

**Architecture:** Two independent pieces sharing one final deploy. (1) A committed, manually-run Playwright script renders 3 distinct HTML invoice/delivery-order documents to JPEG and overwrites the placeholder sample assets — no runtime dependency, no backend change. (2) A small shared `errorMessage()` helper plus `console.error` calls fill the 4 remaining silent-failure gaps identified by audit (`seed-corpus.ts`'s missing try/catch, and 6 un-caught `waitUntil(...)` background D1 writes), while 2 deliberately-silent catches (malformed SSE chunks, malformed client JSON) are left untouched.

**Tech Stack:** TypeScript, Vitest, Playwright (already a project dependency), Cloudflare Workers AI / Pages Functions, Wrangler.

## Global Constraints

- No new logging infrastructure (log aggregation service, structured logging library, alerting) — `console.error` only, matching the pattern already deployed this session (spec §2, §4.2).
- `src/server/sse.ts`'s malformed-stream-chunk catch stays silent — do not add logging there (spec §4.1: routine, high-frequency, already commented).
- The two "invalid JSON body" catches (`idp-handler.ts:48`, `agent-handler.ts:46`) stay silent — malformed client input, not a server bug (spec §4.1).
- `scripts/generate-idp-samples.mjs` must NOT be wired into `predev`/`prebuild` — it's a manually-run, on-demand asset-generation script, not build-time generated data (spec §3.2).
- No backend, schema, or `/api/idp-extract` change of any kind for the sample-image work — the 3 new images are plain static JPEGs consumed exactly like the old placeholders (spec §2).
- Log message format follows `"<context>: <what failed>"` (spec §4.3) — e.g. `'idp-extract: vision extraction request failed'`.
- Verify with `npm test` (Vitest) + a scoped `npx tsc --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --skipLibCheck <files>` — do NOT rely on `npm run check` / `astro check`, which has a known pre-existing OOM in this environment unrelated to this work (spec §5).
- Deploy via `npm run build` then `npx wrangler pages deploy dist --project-name lee-young --branch master --commit-dirty=true` — the project's only deploy path (no Git-connected CI) (spec §6).
- Deploying to production is the same live site debugged earlier this session (`lee-young.pages.dev`) — treat the deploy step (Task 6) as needing the same explicit go-ahead already established in this project's working pattern, not something to run silently.

---

### Task 1: Shared `errorMessage` helper

**Files:**
- Create: `src/server/log.ts`
- Test: `src/server/log.test.ts`

**Interfaces:**
- Produces: `errorMessage(e: unknown): string` — returns `e.message` for `Error` instances, `String(e)` otherwise. Consumed by Tasks 2, 3, and 4 in place of the inline `e instanceof Error ? e.message : e` ternary already used at 3 call sites.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/log.test.ts
import { describe, it, expect } from 'vitest';
import { errorMessage } from './log';

describe('errorMessage', () => {
  it('returns the message from an Error instance', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
  });

  it('stringifies non-Error values', () => {
    expect(errorMessage('plain string')).toBe('plain string');
    expect(errorMessage(42)).toBe('42');
    expect(errorMessage(null)).toBe('null');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/log.test.ts`
Expected: FAIL — `Cannot find module './log'` (file doesn't exist yet).

- [ ] **Step 3: Write the implementation**

```ts
// src/server/log.ts
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/log.test.ts`
Expected: PASS — 2 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/server/log.ts src/server/log.test.ts
git commit -m "feat: add shared errorMessage helper for server-side logging"
```

---

### Task 2: `idp-handler.ts` — refactor to shared helper + catch background log failures

**Files:**
- Modify: `src/server/idp-handler.ts`
- Test: `src/server/idp-handler.test.ts`

**Interfaces:**
- Consumes: `errorMessage` from Task 1 (`./log`).
- No new exports — behavior-preserving except that background `logIdpUsage(...)` failures now log instead of becoming unhandled promise rejections.

- [ ] **Step 1: Write the failing test**

Add to `src/server/idp-handler.test.ts`, inside the existing `describe('handleIdpRequest', ...)` block (after the last existing test, before the closing `});`):

```ts
  it('does not reject and logs a warning when the usage-log write itself fails', async () => {
    const { env } = makeEnv();
    env.DB.prepare = vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({ run: vi.fn().mockRejectedValue(new Error('db unavailable')) }),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));

    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);

    expect(res.status).toBe(200);
    await expect(Promise.all(waitUntilPromises)).resolves.toBeDefined();
    expect(consoleSpy).toHaveBeenCalledWith('idp-extract: usage log write failed', 'db unavailable');
    consoleSpy.mockRestore();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp-handler.test.ts`
Expected: FAIL — the new test's `await expect(Promise.all(waitUntilPromises)).resolves...` rejects (the `logIdpUsage` rejection currently propagates uncaught), or the `consoleSpy` assertion fails because nothing logs that message yet.

- [ ] **Step 3: Implement — add the import and wrap all 3 `waitUntil(logIdpUsage(...))` calls, and switch the 2 existing `console.error` calls to the shared helper**

Add the import at the top of `src/server/idp-handler.ts`:

```ts
import { errorMessage } from './log';
```

Replace the rate-limit branch:

```ts
  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, `idp:${ip}`, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(
      logIdpUsage(env.DB, {
        ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: true, guardrailBlocked: false,
      })
    );
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }
```

with:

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

Replace the success + inner-catch block:

```ts
    try {
      const extraction = parseExtraction(rawText);
      const validated = validateExtraction(extraction);
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: validated.avgConfidenceScore,
          validationPassed: validated.allPassed, rateLimited: false, guardrailBlocked: false,
        })
      );
      return sseResponse(createIdpRevealStream(validated));
    } catch (e) {
      console.error('idp-extract: model output failed to parse/validate', e instanceof Error ? e.message : e);
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: false, guardrailBlocked: false,
        })
      );
      return sseResponse(createIdpErrorStream(UNREADABLE_MESSAGE));
    }
  } catch (e) {
    console.error('idp-extract: vision extraction request failed', e instanceof Error ? e.message : e);
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}
```

with:

```ts
    try {
      const extraction = parseExtraction(rawText);
      const validated = validateExtraction(extraction);
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: validated.avgConfidenceScore,
          validationPassed: validated.allPassed, rateLimited: false, guardrailBlocked: false,
        }).catch((e) => console.error('idp-extract: usage log write failed', errorMessage(e)))
      );
      return sseResponse(createIdpRevealStream(validated));
    } catch (e) {
      console.error('idp-extract: model output failed to parse/validate', errorMessage(e));
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: false, guardrailBlocked: false,
        }).catch((e2) => console.error('idp-extract: usage log write failed', errorMessage(e2)))
      );
      return sseResponse(createIdpErrorStream(UNREADABLE_MESSAGE));
    }
  } catch (e) {
    console.error('idp-extract: vision extraction request failed', errorMessage(e));
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp-handler.test.ts`
Expected: PASS — all tests including the new one.

- [ ] **Step 5: Commit**

```bash
git add src/server/idp-handler.ts src/server/idp-handler.test.ts
git commit -m "fix: catch background usage-log write failures in idp-handler"
```

---

### Task 3: `agent-handler.ts` — refactor to shared helper + catch background log failures

**Files:**
- Modify: `src/server/agent-handler.ts`
- Test: `src/server/agent-handler.test.ts`

**Interfaces:**
- Consumes: `errorMessage` from Task 1 (`./log`).
- No new exports — behavior-preserving except that background `logUsage(...)` failures now log instead of becoming unhandled promise rejections.

- [ ] **Step 1: Write the failing test**

Add to `src/server/agent-handler.test.ts`, inside the existing `describe('handleAgentRequest', ...)` block (after the last existing test, before the closing `});`):

```ts
  it('does not reject and logs a warning when the usage-log write itself fails', async () => {
    const { env } = makeEnv();
    env.DB.prepare = vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({ run: vi.fn().mockRejectedValue(new Error('db unavailable')) }),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));

    const res = await handleAgentRequest(makeRequest({ message: 'Hi there', turnstileToken: 't' }), env, content, waitUntil);

    expect(res.status).toBe(200);
    await expect(Promise.all(waitUntilPromises)).resolves.toBeDefined();
    expect(consoleSpy).toHaveBeenCalledWith('agent-chat: usage log write failed', 'db unavailable');
    consoleSpy.mockRestore();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/agent-handler.test.ts`
Expected: FAIL — same reasons as Task 2 Step 2.

- [ ] **Step 3: Implement — add the import and wrap all 3 `waitUntil(logUsage(...))` calls, switch the existing `console.error` call to the shared helper**

Add the import at the top of `src/server/agent-handler.ts`:

```ts
import { errorMessage } from './log';
```

Replace:

```ts
  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: true, guardrailBlocked: false }));
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }

  const guardrail = checkInput(body.message);
  if (!guardrail.ok) {
    waitUntil(logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: false, guardrailBlocked: true }));
    return jsonError(400, guardrail.reason);
  }
```

with:

```ts
  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: true, guardrailBlocked: false })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }

  const guardrail = checkInput(body.message);
  if (!guardrail.ok) {
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool: null, rateLimited: false, guardrailBlocked: true })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );
    return jsonError(400, guardrail.reason);
  }
```

Replace:

```ts
    waitUntil(logUsage(env.DB, { ip, messageLength: body.message.length, usedTool, rateLimited: false, guardrailBlocked: false }));

    return new Response(sse, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
    });
  } catch (e) {
    console.error('agent-chat: request failed', e instanceof Error ? e.message : e);
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}
```

with:

```ts
    waitUntil(
      logUsage(env.DB, { ip, messageLength: body.message.length, usedTool, rateLimited: false, guardrailBlocked: false })
        .catch((e) => console.error('agent-chat: usage log write failed', errorMessage(e)))
    );

    return new Response(sse, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
    });
  } catch (e) {
    console.error('agent-chat: request failed', errorMessage(e));
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/agent-handler.test.ts`
Expected: PASS — all tests including the new one.

- [ ] **Step 5: Commit**

```bash
git add src/server/agent-handler.ts src/server/agent-handler.test.ts
git commit -m "fix: catch background usage-log write failures in agent-handler"
```

---

### Task 4: `seed-corpus.ts` — add error handling

**Files:**
- Modify: `functions/api/admin/seed-corpus.ts`

**Interfaces:**
- Consumes: `errorMessage` from Task 1 (`../../../src/server/log`).
- No behavior change on the success path or the existing 403 (bad secret) path — only adds a clean 500 JSON response + logging on an embed/upsert failure, where today it would produce Cloudflare's generic unhandled-exception page.

No unit test — matches the file's existing convention (no `functions/**/*.test.ts` exists in this project; thin Pages Function entry points aren't directly unit-tested, only the `src/server/` logic they call is). Verified in Task 6 by local `wrangler pages dev` code review + the pattern already proven correct in Tasks 2–3 (spec §5).

- [ ] **Step 1: Apply the change**

Replace the full contents of `functions/api/admin/seed-corpus.ts` with:

```ts
/// <reference path="../../../worker-configuration.d.ts" />
import { buildCorpusChunks } from '../../../src/server/corpus';
import { embed } from '../../../src/server/ai/provider';
import content from '../../../src/server/data/content.generated.json' with { type: 'json' };
import type { GeneratedContent } from '../../../src/server/data/build-content';
import type { AiBinding, VectorizeBinding } from '../../../src/server/types';
import { errorMessage } from '../../../src/server/log';

interface SeedEnv {
  AI: AiBinding;
  VECTORIZE: VectorizeBinding;
  AI_GATEWAY_ID: string;
  SEED_SECRET: string;
}

export const onRequestPost: PagesFunction<SeedEnv> = async (ctx) => {
  const providedSecret = ctx.request.headers.get('X-Seed-Secret');
  if (!providedSecret || providedSecret !== ctx.env.SEED_SECRET) {
    return new Response('Forbidden', { status: 403 });
  }

  try {
    const chunks = buildCorpusChunks(content as GeneratedContent);
    const vectors = await embed(ctx.env.AI, ctx.env.AI_GATEWAY_ID, chunks.map((c) => c.text));

    await ctx.env.VECTORIZE.upsert(
      chunks.map((c, i) => ({ id: c.id, values: vectors[i], metadata: { text: c.text, source: c.source } }))
    );

    return Response.json({ seeded: chunks.length });
  } catch (e) {
    console.error('seed-corpus: failed to embed/upsert corpus', errorMessage(e));
    return new Response(JSON.stringify({ error: 'Something went wrong. Please try again.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --skipLibCheck functions/api/admin/seed-corpus.ts`
Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add functions/api/admin/seed-corpus.ts
git commit -m "fix: log and cleanly respond to seed-corpus failures instead of crashing raw"
```

---

### Task 5: Generate the 3 real IDP sample images

**Files:**
- Create: `scripts/generate-idp-samples.mjs`
- Modify (regenerated binary output, not hand-edited): `public/idp-samples/sample-clean.jpg`, `public/idp-samples/sample-angled.jpg`, `public/idp-samples/sample-messy.jpg`

**Interfaces:**
- Produces: 3 JPEG files at the exact paths the existing `IdpUploadPanel.astro` markup already references (`/idp-samples/sample-clean.jpg`, `/idp-samples/sample-angled.jpg`, `/idp-samples/sample-messy.jpg` — unchanged, no markup edit needed).
- Consumes: `playwright` (already a project dependency, used by e2e tests).

No unit test — this is a manually-run asset-generation script producing binary output, not application logic (spec §5, §3.2). Verified via visual inspection (Step 3) and the real-model check in Task 6.

- [ ] **Step 1: Write the generation script**

```js
// scripts/generate-idp-samples.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = join(process.cwd(), 'public', 'idp-samples');
mkdirSync(OUT_DIR, { recursive: true });

const CLEAN_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin:0; width:640px; padding:48px; box-sizing:border-box; background:#ffffff; font-family: Arial, Helvetica, sans-serif; color:#1a1a1a; }
  h1 { font-size:22px; margin:0 0 4px; }
  .meta { font-size:13px; color:#444; margin:2px 0; }
  table { border-collapse:collapse; width:100%; margin-top:24px; font-size:13px; }
  th, td { border:1px solid #999; padding:8px 10px; text-align:left; }
  th { background:#f0f0f0; }
  .totals { margin-top:16px; font-size:13px; text-align:right; }
  .totals div { margin:4px 0; }
  .grand { font-weight:bold; font-size:15px; }
</style></head><body>
  <h1>Northwind Office Supplies</h1>
  <div class="meta">Invoice #: INV-8842</div>
  <div class="meta">Date: 2026-06-15</div>
  <table>
    <tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr>
    <tr><td>Copy Paper (A4)</td><td>10</td><td>4.50</td><td>45.00</td></tr>
    <tr><td>Stapler Set</td><td>3</td><td>8.00</td><td>24.00</td></tr>
    <tr><td>Ink Cartridge</td><td>4</td><td>15.00</td><td>60.00</td></tr>
  </table>
  <div class="totals">
    <div>Subtotal: 129.00</div>
    <div>Tax: 7.74</div>
    <div class="grand">Grand Total: 136.74</div>
  </div>
</body></html>`;

const ANGLED_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin:0; width:800px; height:1000px; background:#c9c2b4; display:flex; align-items:center; justify-content:center; }
  .card { width:640px; padding:48px; box-sizing:border-box; background:#ffffff; font-family: Arial, Helvetica, sans-serif; color:#1a1a1a;
    transform: rotate(-5deg); box-shadow: 0 12px 30px rgba(0,0,0,0.35); }
  h1 { font-size:22px; margin:0 0 4px; }
  .meta { font-size:13px; color:#444; margin:2px 0; }
  table { border-collapse:collapse; width:100%; margin-top:24px; font-size:13px; }
  th, td { border:1px solid #999; padding:8px 10px; text-align:left; }
  th { background:#f0f0f0; }
  .totals { margin-top:16px; font-size:13px; text-align:right; }
  .totals div { margin:4px 0; }
  .grand { font-weight:bold; font-size:15px; }
</style></head><body>
  <div class="card">
    <h1>Harbor Freight Logistics</h1>
    <div class="meta">Delivery Order #: DO-3391</div>
    <div class="meta">Date: 2026-06-20</div>
    <table>
      <tr><th>Description</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr>
      <tr><td>Pallet - Steel Beams</td><td>2</td><td>250.00</td><td>500.00</td></tr>
      <tr><td>Pallet - Cement Bags</td><td>5</td><td>40.00</td><td>200.00</td></tr>
    </table>
    <div class="totals">
      <div>Subtotal: 700.00</div>
      <div>Tax: 42.00</div>
      <div class="grand">Grand Total: 742.00</div>
    </div>
  </div>
</body></html>`;

const MESSY_HTML = `<!doctype html><html><head><meta charset="utf-8">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap" rel="stylesheet">
  <style>
  body { margin:0; width:640px; padding:48px; box-sizing:border-box;
    background-color:#fdfaf1;
    background-image: repeating-linear-gradient(#fdfaf1 0px, #fdfaf1 30px, #cfd8e3 31px);
    font-family: 'Patrick Hand', cursive; color:#2b3a55; font-size:19px; }
  h1 { font-size:26px; margin:20px 0 10px; transform: rotate(-1deg); }
  .meta { margin:4px 0; transform: rotate(0.5deg); }
  .item { margin:18px 0 0; transform: rotate(-0.6deg); }
  .item:nth-child(odd) { transform: rotate(0.7deg); }
  .totals { margin-top:28px; }
  .totals div { margin:6px 0; }
  .grand { font-size:22px; }
</style></head><body>
  <h1>Sunrise Bakery Co. - Delivery Note</h1>
  <div class="meta">Note #: DN-1207</div>
  <div class="meta">Date: 2026-06-22</div>
  <div class="item">Sourdough Loaves x12 @ 3.50 = 42.00</div>
  <div class="item">Croissants (box) x6 @ 9.00 = 54.00</div>
  <div class="totals">
    <div>Subtotal: 96.00</div>
    <div>Tax: 5.76</div>
    <div class="grand">Grand Total: 101.76</div>
  </div>
</body></html>`;

const SAMPLES = [
  { file: 'sample-clean.jpg', html: CLEAN_HTML, viewport: { width: 640, height: 620 } },
  { file: 'sample-angled.jpg', html: ANGLED_HTML, viewport: { width: 800, height: 1000 } },
  { file: 'sample-messy.jpg', html: MESSY_HTML, viewport: { width: 640, height: 520 } },
];

const browser = await chromium.launch();
for (const sample of SAMPLES) {
  const page = await browser.newPage({ viewport: sample.viewport });
  await page.setContent(sample.html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const outPath = join(OUT_DIR, sample.file);
  await page.screenshot({ path: outPath, type: 'jpeg', quality: 92 });
  console.log(`Wrote ${outPath}`);
  await page.close();
}
await browser.close();
```

- [ ] **Step 2: Run it**

Run: `node scripts/generate-idp-samples.mjs`
Expected output:
```
Wrote <cwd>/public/idp-samples/sample-clean.jpg
Wrote <cwd>/public/idp-samples/sample-angled.jpg
Wrote <cwd>/public/idp-samples/sample-messy.jpg
```

- [ ] **Step 3: Verify the files are real content, not placeholders**

Run: `ls -la public/idp-samples/`
Expected: each file is several KB to a few hundred KB (not 287 bytes), and `file public/idp-samples/sample-clean.jpg` no longer reports `1x1` pixel dimensions.

Visually inspect each of the 3 generated images (open them, e.g. via an image viewer or the Read tool) to confirm: the clean sample shows a legible flat invoice, the angled sample shows the same style of document visibly rotated with a shadow, and the messy sample shows handwriting-style text on a lined-paper background with the two delivery items and totals all legible.

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-idp-samples.mjs public/idp-samples/sample-clean.jpg public/idp-samples/sample-angled.jpg public/idp-samples/sample-messy.jpg
git commit -m "fix: replace broken 1x1-pixel IDP sample placeholders with real generated invoices"
```

---

### Task 6: Verify, build, deploy, and confirm live

**Files:** None (verification + deploy only).

- [ ] **Step 1: Run the full unit test suite**

Run: `npm test`
Expected: all test files pass, including the 2 new tests from Tasks 2–3 and the 2 new tests from Task 1 (total test count increases by 4 over the pre-plan baseline of 97).

- [ ] **Step 2: Scoped typecheck of every file touched in this plan**

Run: `npx tsc --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --skipLibCheck src/server/log.ts src/server/idp-handler.ts src/server/agent-handler.ts functions/api/admin/seed-corpus.ts`
Expected: 0 errors. (Do not run `npm run check` — see Global Constraints.)

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: build succeeds; `/demos/idp` and `/demos/ask-my-agent` both appear in the generated route list.

- [ ] **Step 4: Deploy**

Run: `npx wrangler pages deploy dist --project-name lee-young --branch master --commit-dirty=true`
Expected: `✨ Deployment complete!` with a deployment URL. Confirm via `npx wrangler pages deployment list --project-name lee-young` that the newest entry's `Environment` is `Production` and `Branch` is `master`.

- [ ] **Step 5: Confirm both demo pages are live**

Run:
```bash
curl -sfL https://lee-young.pages.dev/demos/idp -o /dev/null -w "idp: %{http_code}\n" --max-time 15
curl -sfL https://lee-young.pages.dev/demos/ask-my-agent -o /dev/null -w "agent: %{http_code}\n" --max-time 15
```
Expected: both print `200`.

- [ ] **Step 6: Verify all 3 samples extract successfully against the real production model**

Write a temporary (not committed) verification script:

```js
// scripts/.tmp-verify-samples.mjs — ephemeral, delete after running
import { chromium } from 'playwright';

const SAMPLES = ['clean', 'angled', 'messy'];
const browser = await chromium.launch();

for (const sample of SAMPLES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('https://lee-young.pages.dev/demos/idp', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#idp-dropzone', { state: 'visible' });
  await page.waitForSelector('#idp-verify-badge', { state: 'visible', timeout: 45000 });
  await page.waitForFunction(
    () => (document.querySelector('input[name="cf-turnstile-response"]')?.value ?? '').length > 0,
    { timeout: 45000 }
  );
  await page.click(`.sample[data-sample="${sample}"]`);
  await page.waitForSelector('#idp-result, #idp-result-error', { state: 'visible', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const resultVisible = await page.locator('#idp-result').isVisible();
  const vendor = resultVisible ? await page.locator('#idp-field-vendor').textContent().catch(() => null) : null;
  console.log(sample, 'RESULT_VISIBLE', resultVisible, 'VENDOR', vendor);
  await page.close();
}
await browser.close();
```

Run: `node scripts/.tmp-verify-samples.mjs`
Expected output — all 3 lines show `RESULT_VISIBLE true` with the matching vendor name:
```
clean RESULT_VISIBLE true VENDOR Northwind Office Supplies
angled RESULT_VISIBLE true VENDOR Harbor Freight Logistics
messy RESULT_VISIBLE true VENDOR Sunrise Bakery Co.
```

If any sample instead shows `RESULT_VISIBLE false` (extraction failed), do not consider this plan done — go back to Task 5, adjust that sample's content/legibility (e.g. reduce rotation/messiness, simplify the line-item text format), regenerate, redeploy, and re-run this verification step. Do not ship a sample known to fail (spec §3.1, §3.3).

- [ ] **Step 7: Clean up the temporary verification script**

```bash
rm scripts/.tmp-verify-samples.mjs
```

(Never committed — confirm with `git status --short` that it doesn't appear.)

- [ ] **Step 8: Final check**

Run: `git status --short`
Expected: clean (only the already-committed changes from Tasks 1–5 present in history; no stray files).

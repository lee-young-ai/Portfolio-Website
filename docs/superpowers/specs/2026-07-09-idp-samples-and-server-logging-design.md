# IDP Demo Sample Images + Site-wide Server Error Logging — Design Spec

**Date:** 2026-07-09
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

Two independent, small fixes surfaced while debugging Demo 02 (IDP) in production:

1. **Broken sample images.** The 3 "or try a sample" thumbnails on `/demos/idp` (`public/idp-samples/sample-{clean,angled,messy}.jpg`) are leftover placeholder assets — 287-byte, 1×1-pixel JPEGs with no readable content. Clicking any of them sends a blank image to the vision model, which always fails to extract structured data, regardless of any backend fix. This predates this session (original commit message: "add placeholder IDP sample document images").
2. **Silent server-side failures.** While root-causing an unrelated Workers AI licensing error, it became clear the only way to see what a production request actually failed on was to temporarily hand-add a `console.error`, redeploy, read the log, then redeploy again to revert. Two of three catch blocks were already fixed live during that session (`idp-handler.ts`, `agent-handler.ts`'s outer catch). This spec finishes that audit across the whole site so no future failure requires a debug-redeploy cycle.

**Success criteria:**
- All 3 IDP sample buttons produce a successful, schema-valid extraction when clicked, verified against the real Workers AI vision model (not just a mock).
- Every real server-side failure path in `functions/` and the `src/server/` code it calls ends up in `console.error`, visible via `wrangler pages deployment tail` or the Cloudflare dashboard's Workers Logs, without adding logging noise for expected/routine cases.

## 2. Scope

**In scope:**
- A committed, manually-run generation script that produces 3 distinct, realistic invoice/delivery-order images and overwrites the 3 broken placeholders.
- Verifying all 3 generated images actually extract successfully against the live production endpoint.
- Try/catch + `console.error` in `functions/api/admin/seed-corpus.ts`, which currently has no error handling at all.
- `.catch()` handlers on the 6 `waitUntil(logUsage(...))` / `waitUntil(logIdpUsage(...))` background D1 writes (3 in `agent-handler.ts`, 3 in `idp-handler.ts`) that currently have none.
- A small shared `errorMessage(e: unknown): string` helper to de-duplicate the `e instanceof Error ? e.message : e` pattern now used in 3 files.

**Explicitly out of scope:**
- `src/server/sse.ts`'s malformed-stream-chunk catch — left silent. It fires on routine partial/malformed SSE lines during normal streaming, already has an explanatory comment, and logging it would be noisy rather than useful.
- The two "invalid JSON body" catches (`idp-handler.ts:48`, `agent-handler.ts:46`) — left silent. These represent malformed client requests, not server bugs.
- Any new logging *infrastructure* (log aggregation service, structured logging library, alerting). This is a targeted fix for identified silent-failure gaps, not a new observability platform.
- Changing the D1 `usage_log` / `idp_usage_log` schema or adding error detail columns to them — those tables are for business metrics (pass/fail counts, confidence, rate-limiting), not error diagnostics; `console.error` is the mechanism for the latter.

## 3. Part A — Sample images

### 3.1 Content

Per the confirmed decision, each sample shows **different** invoice/delivery-order content (not the same document re-rendered 3 ways), giving a visitor who clicks through all 3 some variety:

| Sample | Document | Rendering style |
|---|---|---|
| `sample-clean.jpg` | A tidy printed invoice (e.g. "Northwind Office Supplies") | Plain white background, sans-serif, no distortion — simulates a clean scanned PDF |
| `sample-angled.jpg` | A delivery order (e.g. "Harbor Freight Logistics") | Same content style, rendered with a slight CSS rotation (~4–6°) and a subtle drop shadow/background framing — simulates a phone photo taken at an angle |
| `sample-messy.jpg` | A handwritten-style delivery note (e.g. "Sunrise Bakery Co.") | Handwriting web font (e.g. "Patrick Hand" — casual but still legible), lined-paper background texture, slightly uneven line spacing — simulates a messy handwritten note |

All 3 still populate the same extraction schema the backend already validates against (`src/server/idp/validate.ts`): `vendor`, `documentNumber`, `date`, `lineItems[]` (description/quantity/unitPrice/total), `subtotal`, `tax`, `grandTotal`. Line-item totals must sum to the subtotal and subtotal + tax must reconcile to the grand total, so the demo's validation checks pass cleanly (matching what was already verified this session with a synthetic test invoice).

The "messy" sample must stay legible enough for the vision model to actually extract it — "messy" is a difficulty flavor consistent with the original Demo 02 spec's intent ("shows the extraction handle real-world mess"), not a guaranteed-to-fail trap. If the handwriting font proves unreliable during verification (§3.3), fall back to a more legible handwriting font or reduce the messiness (less rotation/spacing variance) rather than shipping a sample that never works.

### 3.2 Generation mechanism

A new committed script, `scripts/generate-idp-samples.mjs`:
- Defines the 3 documents' content and per-sample styling (rotation, font, background) as HTML/CSS, one template per sample.
- Uses Playwright (already a project dependency, used for e2e tests) to load each HTML string and screenshot it to JPEG.
- Writes output directly to `public/idp-samples/sample-clean.jpg`, `sample-angled.jpg`, `sample-messy.jpg`, overwriting the existing placeholders.
- Is **not** wired into `predev`/`prebuild` — sample content is a curated, rarely-changing static asset (same category as the existing sample images themselves), not generated data that needs to stay in sync with source on every build. It's run once now and again only if someone deliberately wants to change the sample content later.

No new runtime dependency: Playwright is already present for e2e testing, and this script only runs manually/at development time — it never ships to the deployed site.

### 3.3 Verification

Per the original Demo 02 spec's explicit requirement ("run all 3 sample docs through the actual Workers AI vision model before considering the feature done" — this can't be verified by unit tests alone), after generation:
1. Deploy the new images (a static-asset-only change — no Function/backend code changes, so this is a low-risk deploy).
2. Drive all 3 sample buttons against the live production endpoint (the same Playwright-against-production approach already used and proven this session) and confirm each returns a schema-valid, successfully-validated extraction.
3. If any sample fails, adjust that sample's content/styling and re-verify — do not ship a sample known to fail.

## 4. Part B — Site-wide server error logging

### 4.1 Inventory (already audited)

| Location | Current state | Action |
|---|---|---|
| `idp-handler.ts` — inner catch (model output parse/validate failure), outer catch (vision extraction request failure) | Already fixed and deployed earlier this session | None — verify still present |
| `agent-handler.ts` — outer catch (request failure) | Already fixed and deployed earlier this session | None — verify still present |
| `functions/api/admin/seed-corpus.ts` | No try/catch at all — an exception produces Cloudflare's generic unhandled-exception page, no logging, no clean JSON error response | Wrap the handler body in try/catch; on failure, `console.error` with context and return a JSON 500, matching the pattern in the other two handlers |
| `waitUntil(logUsage(...))` × 3 in `agent-handler.ts`; `waitUntil(logIdpUsage(...))` × 3 in `idp-handler.ts` | No `.catch()` — a failed D1 insert is a silent unhandled promise rejection with no context | Add `.catch((e) => console.error(...))` to each, identifying which log call failed |
| `src/server/sse.ts` — malformed-chunk catch | Silent, already commented | **No change** — routine, high-frequency, not a bug |
| `idp-handler.ts:48`, `agent-handler.ts:46` — invalid JSON body catches | Silent | **No change** — malformed client input, not a server bug |

### 4.2 Shared helper

Add a small helper (exact file location decided at implementation time — likely alongside other small shared server utilities, e.g. `src/server/types.ts` or a new `src/server/log.ts`):

```ts
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
```

Used at all `console.error` call sites (the 3 already deployed, plus the new ones in `seed-corpus.ts` and the 6 `waitUntil` catches) instead of repeating the ternary inline. This is a pure de-duplication of an already-repeated one-liner — not a new logging abstraction, framework, or wrapper around `console.error` itself.

### 4.3 Log message format

Follow the existing convention from the catches already deployed this session (`"<context>: <what failed>"`, e.g. `'idp-extract: vision extraction request failed'`), so messages are greppable and self-describing in `wrangler pages deployment tail` output without needing to cross-reference source. New messages:
- `seed-corpus: failed to embed/upsert corpus` (or split into two if it's useful to distinguish embedding failures from Vectorize upsert failures at implementation time)
- `agent-chat: usage log write failed`
- `idp-extract: usage log write failed`

## 5. Testing

- **Part A:** No unit tests (matches the existing convention — `idp-demo.ts` and the sample assets themselves are e2e/manual-verified only, not unit-tested). Verification is the live-model check in §3.3. Existing e2e tests that click sample buttons (`idp-demo.spec.ts`) continue to run against mocked responses and are unaffected by the image content change.
- **Part B:** Existing unit test suites for `idp-handler.ts` and `agent-handler.ts` should continue to pass unchanged (behavior-preserving — only adds logging, doesn't change response shapes or status codes). `seed-corpus.ts` currently has no test file; adding one is not required by this spec (out of scope — it doesn't currently have any tests to preserve, and adding a full test suite for an admin-only endpoint is a separate concern from this logging fix), but the try/catch should be manually verified via a local `wrangler pages dev` run that deliberately fails (e.g. wrong `SEED_SECRET` already returns 403 as today; a genuine embed/upsert failure is harder to force locally and is acceptable to verify by code review + the pattern matching the already-proven `idp-handler.ts`/`agent-handler.ts` fixes).
- Full `npm test` + scoped `tsc --noEmit` (the project's `astro check` has a known pre-existing OOM issue in this environment, unrelated to this change) before considering either part done, matching this session's established verification approach.

## 6. Deployment

Both parts are low-risk, additive changes (new static assets; logging-only code changes with no behavior change to response status/shape). Deploy via `wrangler pages deploy dist` after `npm run build`, same manual-deploy flow already used throughout this project (no git-triggered CI — confirmed no Git provider connected to the Cloudflare Pages project). Can be deployed as one combined deploy or two separate ones; no ordering dependency between Part A and Part B.

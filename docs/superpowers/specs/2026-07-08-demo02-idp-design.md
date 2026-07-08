# Demo 02 — Intelligent Document Processing (IDP) — Design Spec

**Date:** 2026-07-08
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

`/demos/idp` currently renders as a "Coming in Phase 2" placeholder (`src/pages/demos/[slug].astro`). This spec wires it up as a real, live demo: a visitor uploads (or picks a sample) invoice / delivery order image, and the demo extracts it into structured JSON — mirroring Lee's real production pipeline (Telegram → Dify → Activepieces → SQL Accounting, 95% extraction accuracy, as referenced in the portfolio design spec and hero pipeline art).

**Success criteria:** the demo must read as production-grade, not a toy LLM wrapper — comparable in polish to commercial IDP tools (Docsumo, Rossum, Nanonets, Textract). Concretely: real per-field confidence (not just LLM self-report — cross-checked by server-side validation), a document viewer with confidence-colored bounding-box overlays, an editable correction flow, and export options. It reuses Demo 01's backend infrastructure (Turnstile, rate limiting, D1 usage logging, SSE streaming) rather than introducing a parallel stack.

## 2. Scope

**In scope:**
- New Pages Function `functions/api/idp-extract.ts` + handler `src/server/idp-handler.ts`
- New modules: `src/server/idp/provider.ts` (vision model call), `src/server/idp/validate.ts` (server-side cross-checks), `src/server/idp/prompts.ts` (extraction prompt/schema)
- New D1 migration `migrations/0002_idp_usage_log.sql` + `src/server/db/idp-usage-log.ts`
- New client script `src/scripts/idp-demo.ts`
- New/modified components under `src/components/` for the upload picker, pipeline trace, and result view (reusing `AgentFlowTrace.astro`'s pattern, not its code — same rationale as Demo 01's flow trace being independently maintainable from `PipelineArt.astro`)
- Modify `src/pages/demos/[slug].astro` — render the new IDP UI for `slug === 'idp'`, replacing the placeholder status text
- 3 curated sample document images (clean scan, angled phone photo, messy/handwritten note) bundled as static assets

**Explicitly out of scope (this spec):**
- PDF upload — deferred (see §6). v1 accepts JPG/PNG/WebP images only.
- User-configurable extraction schema — the field schema (§3.1) is fixed for v1.
- Persisting uploaded images or extracted results server-side — nothing is stored beyond an anonymized usage-log row (matches Demo 01's privacy posture).
- Any real ERP/SQL Accounting integration — the "Sync to ERP" action in the result view is a disabled/mock affordance referencing the real production system, not a functional integration.
- Changes to `ask-my-agent` or `automation-blueprint` demo pages.

## 3. Design

### 3.1 Extraction schema

Fixed JSON schema the model is prompted to return, plus a per-field confidence level (`high` / `medium` / `low`):

- `vendor` (name, address if present)
- `documentNumber` (GRN no. / invoice no.)
- `date`
- `lineItems[]` — description, quantity, unit price, line total
- `subtotal`, `tax`, `grandTotal`

### 3.2 Sample documents

3 preset images bundled as static assets, spanning realistic difficulty: a clean PDF-style scan, an angled phone photo, and a messy/handwritten note. Shown as clickable thumbnails alongside the upload control so a visitor without a real document handy can still see the extraction handle real-world mess.

### 3.3 Input handling

- **Accepted input:** JPG/PNG/WebP, max 5MB, resized/compressed client-side before upload (controls token usage/latency, avoids sending raw multi-MB phone photos).
- **No PDF support in v1** (see §6 for rationale and future path).
- **No server-side persistence** — uploaded image bytes go straight into the Workers AI call and are not written to R2/D1. Only an anonymized usage-log row is recorded (§3.6).
- **Abuse control** — reuses `checkRateLimit` (`src/server/ratelimit.ts`, IP-bucketed per-minute/per-day via `RATE_LIMIT_KV`) and Turnstile verification (`src/server/turnstile.ts`) before any upload is accepted, identical gate to Demo 01.

### 3.4 Architecture: single vision call + real server-side validation + streamed finale

Three architectures were considered:

- **(A) Single call, fully cosmetic pipeline** — cheapest, but the animated "pipeline" stages carry no real backend signal.
- **(B) Real multi-call backend pipeline** (separate transcribe/extract/validate model calls) — makes every UI stage a genuine backend checkpoint, but 2-3x's the model calls and latency per request, and artificially splits "OCR" from "extraction" even though a vision LLM does both in one forward pass.
- **(C) Single call + real server-side validation + streamed finale (chosen)** — one vision-LLM call handles ingest+OCR+extraction together (technically honest, since that's how vision LLMs actually work), followed by a real server-side validation pass (§3.5) against the model's JSON output, then the JSON streams token-by-token to the client as the true model output. Same cost profile as Demo 01 (one model call per request), and the validation step is itself a legitimate differentiating feature rather than decoration.

**Request flow:**
1. Client sends image (base64) + optional sample-doc id to `POST /api/idp-extract`
2. Turnstile token verified, rate limit checked
3. `idp/provider.ts` calls a Workers AI vision model (e.g. `@cf/meta/llama-3.2-11b-vision-instruct` — exact model id to be confirmed against the current Workers AI catalog during implementation) with the image and the extraction prompt/schema from `idp/prompts.ts`
4. Response JSON is parsed; `idp/validate.ts` runs cross-checks against it:
   - do line-item totals sum to `subtotal`?
   - is `date` parseable and unambiguous?
   - is `documentNumber` non-empty?
   - does `subtotal + tax` reconcile with `grandTotal`?
   Each check either confirms or downgrades that field's confidence — the model's self-reported confidence is a starting point, not the final answer.
5. Result streams to the client via SSE (`src/server/sse.ts`, reused from Demo 01) as the finalized, validated JSON
6. An anonymized row is logged via `idp-usage-log.ts` (§3.6)

**Error handling:**
- Unparseable/malformed model output → typed error, frontend shows "couldn't read this document — try another sample"
- Oversized/wrong-type file → rejected client-side before any network call, no backend round trip
- Rate-limit/Turnstile failure → same user-facing messaging pattern as Demo 01

### 3.5 Frontend UX

Extends `src/pages/demos/[slug].astro`'s conditional rendering for `slug === 'idp'` (mirroring how `slug === 'ask-my-agent'` currently gates the chat widget). New client script `src/scripts/idp-demo.ts` (same fetch/stream/Turnstile pattern as `agent-chat.ts`) drives:

1. **Upload/sample picker** — drag-drop or file input, plus the 3 sample thumbnails (§3.2).
2. **Pipeline trace** (reusing `AgentFlowTrace.astro`'s visual pattern, adapted for 3 stages): "Ingest & Read" (covers upload + vision OCR/extraction as one stage, per the architecture decision in §3.4) → "Validate" → "Structured Output" (where JSON begins streaming).
3. **Result view** (validated in the visual-companion mockup session, `result-screen-v2.html`) — this is the core deliverable and must include:
   - **Summary bar:** fields extracted count, line-item count, average confidence, extraction time, a "totals validated" badge
   - **Split layout:** document image on the left with confidence-colored bounding-box overlays (green/amber/red) and a legend, structured fields on the right, grouped as Header / Line items / Totals
   - **Validation checks list:** explicit pass/warn lines (e.g. "✓ line items sum to subtotal", "! date format ambiguous") surfacing the §3.4 validation results directly — this is the visible proof the system isn't blindly trusting the model
   - **Inline correction:** clicking a flagged (low/medium-confidence) field turns it into an editable input; committing an edit re-runs the relevant validation check client-side and updates that field's confidence badge live
   - **Export actions:** "Export JSON" and "Export CSV" generate a client-side Blob download of the current (possibly corrected) data — no backend call
   - **Sync to ERP (disabled):** a visibly disabled button with a tooltip referencing the real production pipeline ("connects to SQL Accounting in the real production pipeline") — reinforces the production-system narrative without implying the demo actually integrates with anything
4. Visual styling uses the site's existing warm-light design tokens (`tokens.css`) and the IDP demo's established amber accent (already used by `DemoCard.astro` for the Demo 02 teaser) — not the neutral/blue palette used in the brainstorming mockup tool, which was for layout/content validation only.

**Known technical risk — bounding-box grounding:** general-purpose vision-language models (including the Workers AI vision model candidates) are not fine-tuned for pixel-accurate grounding the way specialized document-AI models are; prompting the model to also return bounding-box coordinates may prove unreliable in practice. This must be spiked early in implementation against the actual 3 sample documents. **Fallback if unreliable:** drop the image overlay and keep confidence badges in the field list only (still shows per-field confidence, just without doc-image highlighting) — do not ship visibly wrong bounding boxes.

### 3.6 Backend logging

New migration `migrations/0002_idp_usage_log.sql`:

```sql
CREATE TABLE idp_usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT NOT NULL,
  doc_source TEXT NOT NULL,        -- 'sample' | 'upload'
  avg_confidence REAL,
  validation_passed INTEGER NOT NULL DEFAULT 0,
  rate_limited INTEGER NOT NULL DEFAULT 0,
  guardrail_blocked INTEGER NOT NULL DEFAULT 0
);
```

`src/server/db/idp-usage-log.ts` mirrors the existing `usage-log.ts` shape (IP hashed via SHA-256 before storage, same as Demo 01 — no raw IPs ever persisted).

## 4. Testing

- **Unit (Vitest):** `idp/validate.ts` cross-check logic (totals-mismatch, bad date, missing document number, subtotal+tax reconciliation); malformed/partial model-JSON parsing; `idp-usage-log.ts` IP hashing and insert shape (mirrors existing `usage-log.test.ts`).
- **E2E (Playwright, matching the existing chip-auto-submit style):** upload a sample doc → pipeline stages animate in order → structured result renders with summary bar and validation checks → editing a flagged field updates its confidence badge → export button triggers a download.
- **Manual/visual:** run all 3 sample docs (clean / angled / messy) through the actual Workers AI vision model before considering the feature done — prompt-engineered extraction quality and bounding-box reliability (§3.5 risk) cannot be verified by unit tests alone.
- `npm run build` — confirm `/demos/idp` builds and `ask-my-agent`/`automation-blueprint` pages are unaffected.

## 5. Reference mockup

Validated interactively via the brainstorming visual-companion tool (`.superpowers/brainstorm/1318-1783517556/content/result-screen-v2.html`, gitignored — not committed). The result-view description in §3.5 is the authoritative, standalone spec of that mockup; the file itself is a working reference only.

## 6. Out of scope / explicitly deferred

- **PDF upload:** requires either a server-side rendering library (conflicts with the "no self-hosted OCR / no Docker" constraint already established for this demo) or a client-side `pdf.js` dependency to rasterize the first page to an image in-browser before sending. Deferred to a future iteration; the 3 curated samples plus direct image upload cover the v1 demo goals.
- **User-configurable extraction schema** — fixed fields only for v1.
- **Real ERP integration** — "Sync to ERP" stays a disabled/mock affordance.
- **Bounding-box overlay**, if it proves unreliable during implementation (§3.5) — falls back to field-list-only confidence badges.

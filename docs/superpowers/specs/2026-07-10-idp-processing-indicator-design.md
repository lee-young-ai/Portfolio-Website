# IDP Demo Processing Indicator — Design Spec

**Date:** 2026-07-10
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

On `/demos/idp`, after a visitor uploads a document or clicks a sample, there is no clear feedback that extraction is in progress. `startExtraction()` calls `resetResultPanel()`, which keeps the entire result panel — including the uploaded document image itself — hidden (`#idp-result[hidden]`) until the first meaningful data arrives from the streamed response (the `'summary'` field event). The only visible change during that wait is a subtle opacity shift (0.45→1.0) on the first pipeline-trace icon, which is easy to miss and carries no text. A visitor who just uploaded a file sees nothing happen for several seconds and may think the upload failed or did nothing.

**Success criteria:** immediately after upload/sample-click, the visitor sees their document and a clear "Analyzing your document…" indicator; this is replaced by real extracted data as it streams in, exactly as today, with no stale data from a previous run flashing on screen first.

## 2. Scope

**In scope:**
- `src/components/IdpResultPanel.astro` — add a processing indicator element.
- `src/scripts/idp-demo.ts` — reveal the result panel immediately on extraction start instead of waiting for the first streamed field; toggle the processing indicator vs. the stats bar; clear stale field values on reset.

**Explicitly out of scope:**
- No changes to the extraction pipeline, the SSE wire format, or `src/server/idp-handler.ts` — this is frontend-only.
- No changes to `IdpFlowTrace.astro` or `IdpUploadPanel.astro` — the pipeline trace's existing active/done stage animation stays as a complementary signal, unchanged.
- No changes to the other two demo pages.

## 3. Design

### 3.1 Processing indicator markup

In `IdpResultPanel.astro`, add a new element as a sibling to the existing `.summary` stats bar, matching its shape (same card padding/border/radius):

```astro
<div class="processing" id="idp-processing" aria-live="polite">
  <span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>
  <span class="processing-text">Analyzing your document…</span>
</div>
```

Reuses the exact `.typing-dot` three-dot pulse visual already established in the Demo 01 chat panel (`src/pages/demos/[slug].astro`'s `:global(.typing-dot)` rules) for consistency — this component defines its own scoped copy of the same animation (Astro styles are scoped per-component; there's no shared stylesheet to import from).

### 3.2 Visibility state machine

Today: `#idp-result` is `hidden` until the `'summary'` event, at which point it's revealed all at once with real data already in place.

New: `#idp-result` becomes visible immediately when extraction starts. Inside it, `#idp-processing` and `#idp-summary` (the stats bar) toggle against each other:

| Moment | `#idp-result` | `#idp-processing` | `#idp-summary` |
|---|---|---|---|
| Before any upload | `hidden` | — | — |
| Extraction starts (`startExtraction()` called) | visible | visible | `hidden` |
| `'summary'` field event arrives | visible | `hidden` | visible |
| Extraction errors | `hidden` again (existing `showResultError` behavior, unchanged) | — | — |

The document image (`#idp-doc-image`) and name (`#idp-doc-name`) are already set at the very start of `startExtraction()`, before the fetch call — since `#idp-result` is now visible from that point, the uploaded document appears immediately, satisfying the "show the document has uploaded" part of the request.

### 3.3 Stale-data fix

`resetResultPanel()` currently clears the line-items table, checks list, and pipeline-trace stages, but not the individual field values (`#idp-field-vendor`, `#idp-field-documentNumber`, `#idp-field-date`, `#idp-subtotal`, `#idp-tax`, `#idp-grand-total`, confidence badges). This was invisible before because the whole panel stayed hidden until fresh data overwrote it. Now that the panel is visible during processing, `resetResultPanel()` must also reset these to their original `–` placeholder text (and clear confidence badge classes/text) so a second extraction doesn't briefly show the previous run's data before new data streams in.

## 4. Testing

- No unit-test surface (this is DOM state/visibility logic in a client script with no exported pure functions to unit test beyond what's already covered).
- Add one e2e test: start an extraction (mocked `/api/idp-extract` SSE route, matching the existing pattern in `tests/e2e/idp-demo.spec.ts` if one exists, otherwise the pattern from `tests/e2e/agent-chat.spec.ts`), assert `#idp-processing` is visible and `#idp-summary` is hidden immediately after the request starts (before the mocked stream sends its `'summary'` frame), then assert the reverse once the stream completes.
- Manual/visual check: run a real sample extraction locally, screenshot the moment right after clicking a sample (before data arrives) to confirm the processing indicator and document image are both visible, then screenshot after completion to confirm the stats bar correctly replaces it. Also run a second extraction back-to-back and confirm no stale data flashes.

## 5. Out of scope / explicitly deferred

- No changes to the pipeline trace's stage animation styling.
- No changes to the upload panel, PDF picker, or export functionality.
- No changes to any other demo page.

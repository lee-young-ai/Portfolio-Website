# IDP Demo — PDF Upload Support — Design Spec

**Date:** 2026-07-09
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The Demo 02 IDP design spec (`docs/superpowers/specs/2026-07-08-demo02-idp-design.md`, §6) explicitly deferred PDF upload for v1, reasoning that support requires either a server-side rendering library (conflicting with the demo's "no self-hosted OCR / no Docker" constraint) or a client-side PDF library to rasterize a page to an image in-browser before sending. This spec picks up that deferred work: adds PDF as an accepted upload type, with a page-picker for multi-page documents, while keeping the server completely unaware PDFs exist — it only ever receives a rasterized image, exactly as it does today for JPG/PNG/WebP.

**Success criteria:** a visitor can upload a PDF invoice/delivery order, pick which page to extract (for multi-page documents), and get the same extraction experience as an image upload — with no backend changes and no new server-side dependency.

## 2. Scope

**In scope:**
- `application/pdf` added to `idp-demo.ts`'s accepted upload types, 15MB client-side size cap on the raw PDF file (distinct from the existing 5MB cap on the final rasterized image sent to the server).
- New page-picker UI in `IdpUploadPanel.astro`: live single-page preview with Prev/Next navigation, a "Page X of N" label, "Use this page" (confirm) and "Choose a different file" (cancel).
- `pdfjs-dist` added as a new npm dependency, dynamically imported client-side only when a selected file's type is `application/pdf`.
- Refactor: extract the shared "canvas → resized JPEG data URL" logic already used by `resizeImageToDataUrl` into a helper both the image path and the confirmed-PDF-page path call, so there is one implementation of that step, not two.
- Error handling for PDF-specific failure modes (corrupt file, load failure, render failure), reusing the existing `#idp-upload-error` element and the same try/catch pattern just added for undecodable image uploads.
- New e2e test fixture (`tests/e2e/fixtures/`, a small real 2-page PDF) and new e2e test cases covering the picker's navigation, confirm, cancel, and error paths.

**Explicitly out of scope:**
- Any backend, schema, `/api/idp-extract`, or D1 change — the server's contract is unchanged; it still only ever receives one rasterized image per request.
- Rendering/sending multiple pages in one request (considered as "Approach C: all pages combined" during brainstorming, explicitly not chosen).
- A full thumbnail grid of every page (considered as "Approach B," explicitly not chosen in favor of one-page-at-a-time preview, which is both cheaper — never renders pages the visitor doesn't look at — and better matches how someone actually picks a page).
- Server-side rasterization via Cloudflare Browser Rendering (considered, not chosen — would add a new paid Cloudflare binding and real per-request latency to solve a problem client-side rendering already solves for free).

## 3. Design

### 3.1 Input handling

`validateFile` in `src/scripts/idp-demo.ts` accepts `application/pdf` alongside the existing image types, with its own size check: PDFs over 15MB are rejected client-side with a message via `#idp-upload-error`, before any parsing is attempted. This cap is independent of `MAX_UPLOAD_BYTES` (5MB), which continues to apply only to the *rasterized image* ultimately sent to the server — a 15MB PDF that rasterizes down to a small JPEG is fine; the raw PDF bytes never leave the browser.

### 3.2 Page-picker UI

New markup in `IdpUploadPanel.astro`, hidden by default, shown in place of the dropzone once a PDF file is selected:

- `#idp-pdf-preview` — container
- `#idp-pdf-canvas` — the current page rendered at preview scale
- `#idp-pdf-page-label` — "Page X of N"
- `#idp-pdf-prev` / `#idp-pdf-next` — navigation, each disabled at the respective boundary (page 1 / last page)
- `#idp-pdf-confirm` — "Use this page"
- `#idp-pdf-cancel` — "Choose a different file" — tears down the loaded PDF document and returns to the dropzone

### 3.3 Client-side pipeline

`idp-demo.ts` adds a PDF-specific branch inside `handleFile`, parallel to the existing image path:

1. If `file.type === 'application/pdf'`: dynamically `import('pdfjs-dist')` (loaded only for this branch — image-only visitors never fetch this code), load the document, render page 1 to `#idp-pdf-canvas` at a small preview scale, show the picker, update the page label and Prev/Next disabled state.
2. Prev/Next re-render the canvas for the newly selected page index at the same preview scale. Rendering is on-demand per page — the picker never pre-renders pages the visitor hasn't navigated to.
3. "Use this page" re-renders the currently selected page at a higher scale (targeting the same ~1600px max dimension the image path already uses), draws it to an offscreen canvas, and passes that canvas through a **shared** canvas→JPEG-data-URL helper — refactored out of the existing `resizeImageToDataUrl` so the image-upload path and the PDF-confirm path call the same code rather than duplicating the `canvas.toBlob` → `FileReader.readAsDataURL` sequence. The resulting data URL is passed to the existing, unchanged `startExtraction(dataUrl, 'upload', file.name)`.
4. "Choose a different file" discards the loaded pdf.js document and any rendered state, hides the picker, and returns to the dropzone.

### 3.4 Error handling

Every new async step (dynamic import failing, `pdfjs-dist` failing to load/parse the file, a page failing to render) is wrapped in try/catch showing a message via `#idp-upload-error` (e.g., "Couldn't open that PDF — try a different file"). This directly applies the lesson from the recent bug fix where an unguarded `await` in the image-resize path caused a silent, unhandled-rejection failure with zero user feedback — every new PDF code path must not repeat that gap.

## 4. Testing

- No unit tests for the new client code, matching the existing convention for `idp-demo.ts` (untested in isolation; covered by e2e).
- New fixture: `tests/e2e/fixtures/two-page.pdf` — a small, real, valid 2-page PDF (needed because, unlike the "undecodable file" error test, the positive-path tests require pdf.js to actually parse a structurally valid document).
- New e2e cases in `tests/e2e/idp-demo.spec.ts`:
  1. Uploading the fixture shows "Page 1 of 2"; clicking Next shows "Page 2 of 2" and disables Next; clicking Prev returns to "Page 1 of 2" and re-enables Next.
  2. Clicking "Use this page" feeds into the existing mocked `/api/idp-extract` route and renders a result identically to an image upload (reusing the existing `REVEAL_BODY` mock).
  3. Uploading a corrupt/non-PDF file (claiming `application/pdf`) shows a friendly error via `#idp-upload-error`, mirroring the existing undecodable-image-upload test.
  4. Clicking "Choose a different file" hides the picker and returns to the dropzone.

## 5. Out of scope / explicitly deferred

- Multi-page combined extraction (all pages in one request) — considered, not chosen; single selected page only.
- Full thumbnail grid — considered, not chosen; single-page preview with navigation instead.
- Server-side rasterization (Cloudflare Browser Rendering or otherwise) — considered, not chosen; stays entirely client-side, no new backend dependency.

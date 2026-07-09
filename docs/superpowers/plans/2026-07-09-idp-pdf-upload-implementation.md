# IDP Demo PDF Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a visitor upload a PDF to the Demo 02 IDP page, pick which page to extract via a live single-page preview with Prev/Next navigation, and have that page flow through the exact same extraction pipeline an image upload already uses — with zero backend changes.

**Architecture:** `pdfjs-dist` is added as a dependency and dynamically imported client-side only when a selected file is a PDF (image-only visitors never load it). Its worker script is copied to `public/` at build/dev time (a plain static asset, sidestepping known Vite bundling quirks with pdf.js's worker) rather than resolved through Vite's module graph. The confirmed page is rasterized to a canvas and converted to a JPEG data URL through a helper newly shared with the existing image-upload path, then handed to the unchanged `startExtraction` function — the server never knows the source was a PDF.

**Tech Stack:** `pdfjs-dist` (new dependency, verified against v6.1.200), TypeScript, Astro, Playwright.

## Global Constraints

- No backend, schema, or `/api/idp-extract` change of any kind — the server only ever receives one rasterized image per request, exactly as today (spec §2).
- Raw PDF file client-side size cap: 15MB. This is independent of the existing 5MB cap, which continues to apply only to the final rasterized image sent to the server (spec §3.1).
- `pdfjs-dist` must be dynamically imported (`await import('pdfjs-dist')`), only on the branch that handles a selected PDF file — never a static top-level import (spec §3.3).
- Only the single, currently-selected page is ever rasterized at full resolution; other pages are never pre-rendered (spec §2, §3.3).
- `docSource` sent to the server stays `'upload'` for PDF-derived images — no new enum value (spec §3.3, carried from the parent Demo 02 spec).
- Every new async step (PDF load, page render) must show a friendly message via the existing `#idp-upload-error` element on failure — never a silent/unhandled-rejection failure (spec §3.4; this directly continues the fix already applied for undecodable image uploads).
- No unit tests for `src/scripts/idp-demo.ts` — matches the file's existing, established convention of being covered by e2e tests only, not unit tests.

---

### Task 1: Add pdfjs-dist dependency + worker asset script

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json` (via `npm install`)
- Create: `scripts/copy-pdf-worker.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces: an npm script `copy:pdf-worker` that copies `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` to `public/pdf.worker.min.mjs`, wired into `prebuild`/`predev` so the file always exists before the site is built or served. Consumed by Task 4's client code, which sets `pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'`.

- [ ] **Step 1: Install the dependency**

Run: `npm install pdfjs-dist@6.1.200`
Expected: `package.json`'s `dependencies` gains `"pdfjs-dist": "^6.1.200"` (or the exact installed range npm writes), `package-lock.json` updates accordingly.

- [ ] **Step 2: Write the worker-copy script**

```ts
// scripts/copy-pdf-worker.ts
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = join(process.cwd(), 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
const DEST_DIR = join(process.cwd(), 'public');
const DEST = join(DEST_DIR, 'pdf.worker.min.mjs');

mkdirSync(DEST_DIR, { recursive: true });
copyFileSync(SOURCE, DEST);
console.log(`Copied pdf.js worker to ${DEST}`);
```

- [ ] **Step 3: Wire the script into `package.json`**

Add a new script, and extend the existing `prebuild`/`predev` scripts (do not remove `generate:data` from them):

```json
"copy:pdf-worker": "node scripts/copy-pdf-worker.ts",
"prebuild": "npm run generate:data && npm run copy:pdf-worker",
"predev": "npm run generate:data && npm run copy:pdf-worker",
```

- [ ] **Step 4: Add the generated worker file to `.gitignore`**

In `.gitignore`, under the existing `# Build output` section (alongside `src/server/data/content.generated.json`):

```
public/pdf.worker.min.mjs
```

- [ ] **Step 5: Run the script directly and verify**

Run: `npm run copy:pdf-worker`
Expected output: `Copied pdf.js worker to <absolute path>/public/pdf.worker.min.mjs`

Run: `ls -la public/pdf.worker.min.mjs` (or `Get-Item public/pdf.worker.min.mjs` on Windows PowerShell)
Expected: file exists, non-zero size (the real `pdf.worker.min.mjs` from `pdfjs-dist@6.1.200` is several hundred KB).

- [ ] **Step 6: Verify it also runs automatically via `predev`**

Run: `rm public/pdf.worker.min.mjs` (or delete it manually), then `npm run predev`
Expected: the file is regenerated (confirms the lifecycle hook works, not just the raw script).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json scripts/copy-pdf-worker.ts .gitignore
git commit -m "feat: add pdfjs-dist dependency and worker asset copy script"
```

Note: `public/pdf.worker.min.mjs` itself is gitignored (Step 4) — do not `git add` it.

---

### Task 2: Extract shared canvas→JPEG data-URL helper

**Files:**
- Modify: `src/scripts/idp-demo.ts:211-234` (the existing `resizeImageToDataUrl` function)

**Interfaces:**
- Produces: `canvasToJpegDataUrl(canvas: HTMLCanvasElement): Promise<string>` — a pure extraction of `resizeImageToDataUrl`'s existing blob-encoding logic, with no behavior change. Consumed by Task 4's PDF-confirm path (`confirmPdfPage`), which needs the identical canvas→data-URL step the image path already has, without duplicating it.

This is a pure refactor — the existing function's observable behavior (input: a `File`; output: a resized JPEG data URL, or a rejected promise on failure) must be identical before and after. There is no dedicated test for this step alone (no unit tests exist for this file); it is verified by the full e2e suite continuing to pass unchanged in Step 3, since none of that suite's assertions should need to change for a behavior-preserving refactor.

- [ ] **Step 1: Apply the refactor**

Replace the current `resizeImageToDataUrl` function (currently at `src/scripts/idp-demo.ts:211-234`):

```ts
async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode image'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }, 'image/jpeg', JPEG_QUALITY);
  });
}
```

with:

```ts
function canvasToJpegDataUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode image'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }, 'image/jpeg', JPEG_QUALITY);
  });
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvasToJpegDataUrl(canvas);
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run check`
Expected: 0 errors (same pre-existing hints as before this change, none new).

- [ ] **Step 3: Confirm the existing e2e suite is unaffected**

Run: `npx playwright test idp-demo.spec.ts`
Expected: all existing tests still pass (5 tests before this plan's Task 5 adds more), proving the refactor didn't change observable behavior.

- [ ] **Step 4: Commit**

```bash
git add src/scripts/idp-demo.ts
git commit -m "refactor: extract shared canvas-to-JPEG helper for reuse by PDF upload path"
```

---

### Task 3: Add PDF page-picker markup to `IdpUploadPanel.astro`

**Files:**
- Modify: `src/components/IdpUploadPanel.astro`

**Interfaces:**
- Produces new DOM element IDs consumed by Task 4's client script: `#idp-pdf-preview` (container, hidden by default), `#idp-pdf-canvas`, `#idp-pdf-page-label`, `#idp-pdf-prev`, `#idp-pdf-next`, `#idp-pdf-confirm`, `#idp-pdf-cancel`. Also adds `id="idp-samples"` to the existing sample-picker container (previously unidentified) so Task 4 can toggle its visibility alongside the dropzone.

No unit tests — static markup with no logic, same convention as the original `IdpUploadPanel.astro` (verified via `npm run build` only).

- [ ] **Step 1: Replace the component's template and add the new markup**

Replace the full contents of `src/components/IdpUploadPanel.astro` with:

```astro
---
---
<div id="idp-upload" class="upload">
  <label for="idp-file-input" id="idp-dropzone" class="dropzone">
    <span class="dz-icon" aria-hidden="true">⬆</span>
    <span class="dz-text">Drop an invoice or delivery order image or PDF, or click to choose a file</span>
    <span class="dz-hint mono">JPG · PNG · WebP — max 5MB · PDF — max 15MB</span>
  </label>
  <input id="idp-file-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden />
  <div id="idp-samples" class="samples">
    <span class="samples-label mono">or try a sample:</span>
    <div class="sample-row">
      <button type="button" class="sample" data-sample="clean"><img src="/idp-samples/sample-clean.jpg" alt="Clean scanned delivery order sample" /><span>Clean scan</span></button>
      <button type="button" class="sample" data-sample="angled"><img src="/idp-samples/sample-angled.jpg" alt="Angled phone photo of an invoice sample" /><span>Phone photo</span></button>
      <button type="button" class="sample" data-sample="messy"><img src="/idp-samples/sample-messy.jpg" alt="Messy handwritten delivery order sample" /><span>Messy note</span></button>
    </div>
  </div>
  <div id="idp-pdf-preview" class="pdf-preview" hidden>
    <canvas id="idp-pdf-canvas" class="pdf-canvas"></canvas>
    <div class="pdf-controls">
      <button type="button" id="idp-pdf-prev" class="pdf-nav" aria-label="Previous page">‹</button>
      <span id="idp-pdf-page-label" class="pdf-page-label mono">Page 1 of 1</span>
      <button type="button" id="idp-pdf-next" class="pdf-nav" aria-label="Next page">›</button>
    </div>
    <div class="pdf-actions">
      <button type="button" id="idp-pdf-confirm" class="btn">Use this page</button>
      <button type="button" id="idp-pdf-cancel" class="btn ghost">Choose a different file</button>
    </div>
  </div>
  <p id="idp-upload-error" class="upload-error mono" hidden></p>
</div>
<style>
  .upload{margin:24px 0}
  .dropzone{display:flex;flex-direction:column;align-items:center;gap:6px;border:2px dashed var(--border);border-radius:16px;padding:28px 16px;cursor:pointer;text-align:center;transition:border-color .2s,background .2s}
  .dropzone:hover,.dropzone.dragover{border-color:var(--amber);background:color-mix(in srgb, var(--amber) 6%, transparent)}
  .dz-icon{font-size:22px}
  .dz-text{font-size:14px;color:var(--ink)}
  .dz-hint{font-size:11px;color:var(--muted)}
  .samples{margin-top:16px}
  .samples-label{font-size:11px;color:var(--muted);display:block;margin-bottom:8px}
  .sample-row{display:flex;gap:10px;flex-wrap:wrap}
  .sample{display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--card);border:1px solid var(--border);border-radius:12px;padding:8px;cursor:pointer;font-size:11px;color:var(--muted);width:100px}
  .sample:hover{border-color:var(--amber)}
  .sample img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px}
  .upload-error{color:var(--coral-text);font-size:12px;margin-top:10px}
  .upload-error[hidden]{display:none}
  .pdf-preview{text-align:center}
  .pdf-canvas{max-width:100%;border:1px solid var(--border);border-radius:12px;background:var(--bg2)}
  .pdf-controls{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:10px}
  .pdf-nav{width:32px;height:32px;border-radius:8px;border:1px solid var(--border);background:var(--card);cursor:pointer;font-size:16px;display:flex;align-items:center;justify-content:center;color:var(--ink)}
  .pdf-nav:disabled{opacity:.4;cursor:not-allowed}
  .pdf-page-label{font-size:12px;color:var(--muted)}
  .pdf-actions{display:flex;gap:10px;justify-content:center;margin-top:14px;flex-wrap:wrap}
  .btn{background:linear-gradient(135deg,var(--coral),var(--amber));color:var(--card);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
  .btn.ghost{background:transparent;border:1px solid var(--border);color:var(--ink)}
</style>
```

- [ ] **Step 2: Build to confirm no errors**

Run: `npm run build`
Expected: build succeeds; `/demos/idp` builds with no errors (the `#idp-pdf-*` IDs aren't referenced by any script yet — that's Task 4 — so this step only confirms the markup itself is valid Astro/HTML).

- [ ] **Step 3: Commit**

```bash
git add src/components/IdpUploadPanel.astro
git commit -m "feat: add PDF page-picker markup to the IDP upload panel"
```

---

### Task 4: PDF loading, rendering, and navigation logic

**Files:**
- Modify: `src/scripts/idp-demo.ts`

**Interfaces:**
- Consumes: `canvasToJpegDataUrl` (Task 2), the DOM IDs from Task 3, and `pdfjs-dist`'s `getDocument`/`GlobalWorkerOptions`/`PDFDocumentProxy` (verified against the installed `pdfjs-dist@6.1.200` API: `getDocument({data}).promise` resolves a `PDFDocumentProxy` with `.numPages: number` and `.getPage(n: number): Promise<PDFPageProxy>`; `PDFPageProxy.getViewport({scale}): PageViewport` with `.width`/`.height`; `PDFPageProxy.render({canvasContext, canvas, viewport}).promise` resolves when rendering completes).
- Produces: no new exports (this is a page-entry script, same as the rest of the file) — but the behavior it wires up (PDF branch in `handleFile`, Prev/Next/confirm/cancel handlers) is what Task 5's e2e tests exercise.

No unit tests (see Global Constraints). Verified via `npm run check` and `npm run build` in this task; end-to-end behavior is verified by Task 5's e2e tests.

- [ ] **Step 1: Add the type-only import and new constants**

At the top of `src/scripts/idp-demo.ts`, after the existing `export {};` line, add:

```ts
import type { PDFDocumentProxy } from 'pdfjs-dist';
```

Near the existing `const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];` line, replace it and the surrounding constants with:

```ts
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPTED_PDF_TYPE = 'application/pdf';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const PDF_PREVIEW_SCALE = 1;
```

(`MAX_DIMENSION` and `JPEG_QUALITY` already exist in the file from before this plan — keep their existing values, this step is just showing the full constant block for context. `PDF_PREVIEW_SCALE` is new.)

Add module-level PDF state alongside the existing `exportState`/`checksState` variables:

```ts
let pdfDoc: PDFDocumentProxy | null = null;
let pdfCurrentPageIndex = 1;
```

- [ ] **Step 2: Update `validateFile` to branch on PDF vs image**

Replace the existing `validateFile` function:

```ts
function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Please upload a JPG, PNG, or WebP image.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Image is too large (max 5MB).';
  return null;
}
```

with:

```ts
function validateFile(file: File): string | null {
  if (file.type === ACCEPTED_PDF_TYPE) {
    if (file.size > MAX_PDF_BYTES) return 'PDF is too large (max 15MB).';
    return null;
  }
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Please upload a JPG, PNG, WebP image, or a PDF.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Image is too large (max 5MB).';
  return null;
}
```

- [ ] **Step 3: Add the dropzone/picker visibility helpers**

Add these functions near `resetResultPanel`/`showResultError` (same section of the file):

```ts
function showDropzone() {
  el<HTMLElement>('idp-dropzone').hidden = false;
  el<HTMLElement>('idp-samples').hidden = false;
  el<HTMLElement>('idp-pdf-preview').hidden = true;
}

function showPdfPreview() {
  el<HTMLElement>('idp-dropzone').hidden = true;
  el<HTMLElement>('idp-samples').hidden = true;
  el<HTMLElement>('idp-pdf-preview').hidden = false;
}
```

- [ ] **Step 4: Add PDF page rendering and the picker lifecycle**

Add these functions near `resizeImageToDataUrl`/`canvasToJpegDataUrl` (same section):

```ts
async function renderPdfPage(pageNumber: number, scale: number): Promise<HTMLCanvasElement> {
  if (!pdfDoc) throw new Error('No PDF loaded');
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return canvas;
}

async function renderPdfPreview() {
  const canvas = await renderPdfPage(pdfCurrentPageIndex, PDF_PREVIEW_SCALE);
  const target = el<HTMLCanvasElement>('idp-pdf-canvas');
  target.width = canvas.width;
  target.height = canvas.height;
  const ctx = target.getContext('2d');
  ctx?.drawImage(canvas, 0, 0);

  const total = pdfDoc?.numPages ?? 1;
  el<HTMLElement>('idp-pdf-page-label').textContent = `Page ${pdfCurrentPageIndex} of ${total}`;
  el<HTMLButtonElement>('idp-pdf-prev').disabled = pdfCurrentPageIndex <= 1;
  el<HTMLButtonElement>('idp-pdf-next').disabled = pdfCurrentPageIndex >= total;
}

async function openPdfPicker(file: File) {
  const errorBox = el<HTMLElement>('idp-upload-error');
  try {
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const data = new Uint8Array(await file.arrayBuffer());
    pdfDoc = await pdfjsLib.getDocument({ data }).promise;
    pdfCurrentPageIndex = 1;
    await renderPdfPreview();
    showPdfPreview();
  } catch {
    errorBox.textContent = "Couldn't open that PDF — try a different file or one of the samples below.";
    errorBox.hidden = false;
    pdfDoc = null;
  }
}

function closePdfPicker() {
  pdfDoc = null;
  pdfCurrentPageIndex = 1;
  showDropzone();
}

async function confirmPdfPage() {
  if (!pdfDoc) return;
  const errorBox = el<HTMLElement>('idp-upload-error');
  const docName = `pdf-page-${pdfCurrentPageIndex}.jpg`;
  try {
    const page = await pdfDoc.getPage(pdfCurrentPageIndex);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = MAX_DIMENSION / Math.max(baseViewport.width, baseViewport.height);
    const canvas = await renderPdfPage(pdfCurrentPageIndex, scale);
    const dataUrl = await canvasToJpegDataUrl(canvas);
    closePdfPicker();
    void startExtraction(dataUrl, 'upload', docName);
  } catch {
    errorBox.textContent = "Couldn't process that page — try a different file or one of the samples below.";
    errorBox.hidden = false;
  }
}
```

- [ ] **Step 5: Branch `handleFile` on file type**

Replace the existing `handleFile` function (inside the `if (typeof document !== 'undefined')` block):

```ts
  async function handleFile(file: File) {
    const error = validateFile(file);
    const errorBox = el<HTMLElement>('idp-upload-error');
    if (error) {
      errorBox.textContent = error;
      errorBox.hidden = false;
      return;
    }
    errorBox.hidden = true;
    const dataUrl = await resizeImageToDataUrl(file);
    void startExtraction(dataUrl, 'upload', file.name);
  }
```

with:

```ts
  async function handleFile(file: File) {
    const error = validateFile(file);
    const errorBox = el<HTMLElement>('idp-upload-error');
    if (error) {
      errorBox.textContent = error;
      errorBox.hidden = false;
      return;
    }
    errorBox.hidden = true;

    if (file.type === ACCEPTED_PDF_TYPE) {
      await openPdfPicker(file);
      return;
    }

    let dataUrl: string;
    try {
      dataUrl = await resizeImageToDataUrl(file);
    } catch {
      errorBox.textContent = "Couldn't read that image — try a different file or one of the samples below.";
      errorBox.hidden = false;
      return;
    }
    void startExtraction(dataUrl, 'upload', file.name);
  }
```

(This preserves the existing image-decode error handling that was added in the prior bug fix — only the new PDF branch is added above it.)

- [ ] **Step 6: Wire the Prev/Next/confirm/cancel event listeners**

In the same `if (typeof document !== 'undefined')` block, alongside the existing `fileInput`/`dropzone` listeners, add:

```ts
  document.getElementById('idp-pdf-prev')?.addEventListener('click', () => {
    if (pdfCurrentPageIndex > 1) {
      pdfCurrentPageIndex--;
      void renderPdfPreview();
    }
  });

  document.getElementById('idp-pdf-next')?.addEventListener('click', () => {
    const total = pdfDoc?.numPages ?? 1;
    if (pdfCurrentPageIndex < total) {
      pdfCurrentPageIndex++;
      void renderPdfPreview();
    }
  });

  document.getElementById('idp-pdf-confirm')?.addEventListener('click', () => void confirmPdfPage());
  document.getElementById('idp-pdf-cancel')?.addEventListener('click', closePdfPicker);
```

- [ ] **Step 7: Typecheck and build**

Run: `npm run check`
Expected: 0 errors.

Run: `npm run build`
Expected: build succeeds (this also exercises the `prebuild` → `copy:pdf-worker` hook from Task 1, confirming `public/pdf.worker.min.mjs` exists before the static site is generated).

- [ ] **Step 8: Commit**

```bash
git add src/scripts/idp-demo.ts
git commit -m "feat: add PDF page-picker loading, rendering, and navigation"
```

---

### Task 5: Test fixture + e2e tests

**Files:**
- Create: `tests/e2e/fixtures/two-page.pdf`
- Modify: `tests/e2e/idp-demo.spec.ts`

**Interfaces:**
- Consumes: the DOM IDs from Task 3 and the behavior from Task 4.

- [ ] **Step 1: Generate the 2-page fixture PDF**

Run (uses `pdf-lib`, installed transiently — not added as a project dependency, since it's only needed to generate this one committed binary fixture, not at runtime or in CI):

```bash
npm install pdf-lib@1.17.1 --no-save
mkdir -p tests/e2e/fixtures
node -e "
const { PDFDocument, StandardFonts } = require('pdf-lib');
(async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const page = doc.addPage([300, 400]);
    page.drawText('Test PDF - Page ' + i, { x: 20, y: 350, size: 18, font });
  }
  const bytes = await doc.save();
  require('fs').writeFileSync('tests/e2e/fixtures/two-page.pdf', bytes);
  console.log('wrote', bytes.length, 'bytes');
})();
"
```

Expected output: `wrote <N> bytes` where N is roughly 1000-1200 (a two-page PDF with minimal text is small).

- [ ] **Step 2: Add the new e2e test cases**

In `tests/e2e/idp-demo.spec.ts`, add these test cases (the file already has a `REVEAL_BODY` constant defined near the top from the original Demo 02 implementation — reuse it, do not redefine it):

```ts
test('PDF: navigating pages and confirming extracts the selected page', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', 'tests/e2e/fixtures/two-page.pdf');

  await expect(page.locator('#idp-pdf-preview')).toBeVisible();
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 1 of 2');
  await expect(page.locator('#idp-pdf-prev')).toBeDisabled();
  await expect(page.locator('#idp-pdf-next')).toBeEnabled();

  await page.click('#idp-pdf-next');
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 2 of 2');
  await expect(page.locator('#idp-pdf-next')).toBeDisabled();

  await page.click('#idp-pdf-prev');
  await expect(page.locator('#idp-pdf-page-label')).toHaveText('Page 1 of 2');
  await expect(page.locator('#idp-pdf-next')).toBeEnabled();

  await page.click('#idp-pdf-confirm');
  await expect(page.locator('#idp-result')).toBeVisible();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
});

test('PDF: choosing a different file cancels back to the dropzone', async ({ page }) => {
  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', 'tests/e2e/fixtures/two-page.pdf');
  await expect(page.locator('#idp-pdf-preview')).toBeVisible();

  await page.click('#idp-pdf-cancel');
  await expect(page.locator('#idp-pdf-preview')).toBeHidden();
  await expect(page.locator('#idp-dropzone')).toBeVisible();
});

test('PDF: shows a friendly error for a corrupt file', async ({ page }) => {
  await page.goto('/demos/idp');
  await page.setInputFiles('#idp-file-input', {
    name: 'corrupt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('not a real pdf file'),
  });

  await expect(page.locator('#idp-upload-error')).toBeVisible();
  await expect(page.locator('#idp-upload-error')).toContainText("Couldn't open that PDF");
});
```

- [ ] **Step 3: Run the new tests**

Run: `npx playwright test idp-demo.spec.ts`
Expected: all tests pass — the 5 pre-existing tests plus these 3 new ones (8 total).

- [ ] **Step 4: Run the full e2e suite to confirm no regressions**

Run: `npm run test:e2e`
Expected: all tests across `agent-chat.spec.ts`, `idp-demo.spec.ts`, and `site.spec.ts` pass.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/fixtures/two-page.pdf tests/e2e/idp-demo.spec.ts
git commit -m "test: add e2e coverage for the IDP PDF page-picker"
```

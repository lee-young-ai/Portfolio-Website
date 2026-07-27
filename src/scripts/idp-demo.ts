export {};

import type { PDFDocumentProxy } from 'pdfjs-dist';

interface RevealEvent {
  field?: string;
  value?: unknown;
  confidence?: 'high' | 'medium' | 'low';
  done?: boolean;
  error?: string;
}

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface ExportState {
  vendor: string;
  documentNumber: string;
  date: string;
  lineItems: LineItem[];
  subtotal: number;
  tax: number;
  grandTotal: number;
}

interface CheckState {
  id: string;
  label: string;
  passed: boolean;
}

const exportState: ExportState = {
  vendor: '', documentNumber: '', date: '', lineItems: [], subtotal: 0, tax: 0, grandTotal: 0,
};
let checksState: CheckState[] = [];

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ACCEPTED_PDF_TYPE = 'application/pdf';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const PDF_PREVIEW_SCALE = 1;

let pdfDoc: PDFDocumentProxy | null = null;
let pdfCurrentPageIndex = 1;

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function setStage(index: number, state: 'active' | 'done') {
  const stage = document.getElementById(`idp-stage-${index}`);
  if (!stage) return;
  if (state === 'done') stage.classList.remove('active');
  stage.classList.add(state);
}

function resetStages() {
  [0, 1, 2].forEach((i) => document.getElementById(`idp-stage-${i}`)?.classList.remove('active', 'done'));
}

function renderConfidence(elId: string, confidence: 'high' | 'medium' | 'low' | undefined) {
  const badge = document.getElementById(elId);
  if (!badge || !confidence) return;
  badge.textContent = confidence.toUpperCase();
  badge.className = `conf conf-${confidence}`;
}

function renderLineItems(items: LineItem[]) {
  const tbody = el<HTMLTableSectionElement>('idp-line-items');
  tbody.innerHTML = '';
  for (const item of items) {
    const tr = document.createElement('tr');
    tr.className = 'li-row';
    tr.innerHTML = `<td>${escapeHtml(item.description)}</td><td>${item.quantity}</td><td>${item.unitPrice.toFixed(2)}</td><td>${item.total.toFixed(2)}</td>`;
    tbody.appendChild(tr);
  }
}

function renderChecks(checks: CheckState[]) {
  const list = el<HTMLUListElement>('idp-checks');
  list.innerHTML = '';
  for (const check of checks) {
    const li = document.createElement('li');
    li.className = check.passed ? 'check pass' : 'check warn';
    li.textContent = check.label;
    list.appendChild(li);
  }
  const badge = document.getElementById('idp-validated-badge');
  if (badge) badge.hidden = !checks.every((c) => c.passed);
}

function resetResultPanel() {
  el<HTMLElement>('idp-result').hidden = false;
  el<HTMLElement>('idp-summary').hidden = true;
  el<HTMLElement>('idp-processing').hidden = false;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = true;
  errorBox.textContent = '';
  el<HTMLTableSectionElement>('idp-line-items').innerHTML = '';
  el<HTMLUListElement>('idp-checks').innerHTML = '';
  el<HTMLElement>('idp-field-vendor').textContent = '–';
  el<HTMLElement>('idp-field-documentNumber').textContent = '–';
  el<HTMLInputElement>('idp-field-date').value = '';
  el<HTMLElement>('idp-subtotal').textContent = '–';
  el<HTMLElement>('idp-tax').textContent = '–';
  el<HTMLElement>('idp-grand-total').textContent = '–';
  ['idp-conf-vendor', 'idp-conf-documentNumber', 'idp-conf-date'].forEach((id) => {
    const badge = document.getElementById(id);
    if (badge) { badge.textContent = ''; badge.className = 'conf'; }
  });
  el<HTMLElement>('idp-validated-badge').hidden = true;
  resetStages();
}

function showResultError(message: string) {
  el<HTMLElement>('idp-result').hidden = true;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = false;
  errorBox.textContent = message;
}

function showLimitReached(message?: string) {
  const upload = document.getElementById('idp-upload');
  const result = document.getElementById('idp-result');
  const resultError = document.getElementById('idp-result-error');
  const takeover = document.getElementById('idp-limit-reached');
  if (upload) upload.hidden = true;
  if (result) result.hidden = true;
  if (resultError) resultError.hidden = true;
  if (takeover) {
    // The actual try-count is configured server-side (IDP_LIFETIME_LIMIT)
    // and can change without a code deploy, so prefer the server's message
    // text over the static copy baked into this component at build time.
    if (message) {
      const sub = takeover.querySelector('.limit-sub');
      if (sub) sub.textContent = message;
    }
    takeover.hidden = false;
  }
}

function handleField(event: RevealEvent) {
  if (event.field === 'summary') {
    const v = event.value as { fieldsCount: number; lineItemCount: number; avgConfidencePercent: number };
    el<HTMLElement>('idp-stat-fields').textContent = String(v.fieldsCount);
    el<HTMLElement>('idp-stat-items').textContent = String(v.lineItemCount);
    el<HTMLElement>('idp-stat-confidence').textContent = `${v.avgConfidencePercent}%`;
    el<HTMLElement>('idp-processing').hidden = true;
    el<HTMLElement>('idp-summary').hidden = false;
    setStage(0, 'done');
    setStage(1, 'done');
    setStage(2, 'active');
    return;
  }
  if (event.field === 'vendor') {
    exportState.vendor = event.value as string;
    el<HTMLElement>('idp-field-vendor').textContent = exportState.vendor;
    renderConfidence('idp-conf-vendor', event.confidence);
  } else if (event.field === 'documentNumber') {
    exportState.documentNumber = event.value as string;
    el<HTMLElement>('idp-field-documentNumber').textContent = exportState.documentNumber;
    renderConfidence('idp-conf-documentNumber', event.confidence);
  } else if (event.field === 'date') {
    exportState.date = event.value as string;
    el<HTMLInputElement>('idp-field-date').value = exportState.date;
    renderConfidence('idp-conf-date', event.confidence);
  } else if (event.field === 'lineItems') {
    exportState.lineItems = event.value as LineItem[];
    renderLineItems(exportState.lineItems);
  } else if (event.field === 'totals') {
    const t = event.value as { subtotal: number; tax: number; grandTotal: number };
    exportState.subtotal = t.subtotal;
    exportState.tax = t.tax;
    exportState.grandTotal = t.grandTotal;
    el<HTMLElement>('idp-subtotal').textContent = t.subtotal.toFixed(2);
    el<HTMLElement>('idp-tax').textContent = t.tax.toFixed(2);
    el<HTMLElement>('idp-grand-total').textContent = t.grandTotal.toFixed(2);
  } else if (event.field === 'checks') {
    checksState = event.value as CheckState[];
    renderChecks(checksState);
    setStage(2, 'done');
  }
}

async function startExtraction(imageDataUrl: string, docSource: 'sample' | 'upload', docName: string) {
  resetResultPanel();
  el<HTMLImageElement>('idp-doc-image').src = imageDataUrl;
  el<HTMLElement>('idp-doc-name').textContent = docName;
  setStage(0, 'active');

  const tokenInput = document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
  const res = await fetch('/api/idp-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl, docSource, turnstileToken: tokenInput?.value ?? '' }),
  });
  // Turnstile tokens are single-use — reset right after reading it so a
  // fresh token is ready before the visitor tries a second document.
  (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    const errObj = err as { error?: string; limitReached?: boolean };
    if (errObj.limitReached) {
      showLimitReached(errObj.error);
      return;
    }
    showResultError(errObj.error ?? 'Something went wrong. Please try again.');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const trimmed = frame.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as RevealEvent;
        if (parsed.error) {
          showResultError(parsed.error);
        } else if (parsed.field) {
          handleField(parsed);
        }
      } catch {
        // Ignore a malformed frame rather than breaking the whole render.
      }
    }
  }
}

function validateFile(file: File): string | null {
  if (file.type === ACCEPTED_PDF_TYPE) {
    if (file.size > MAX_PDF_BYTES) return 'PDF is too large (max 15MB).';
    return null;
  }
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Please upload a JPG, PNG, WebP image, or a PDF.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Image is too large (max 5MB).';
  return null;
}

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

async function sampleToDataUrl(path: string): Promise<string> {
  const res = await fetch(path);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function exportJson() {
  downloadBlob(JSON.stringify(exportState, null, 2), 'extracted-document.json', 'application/json');
}

function exportCsv() {
  const rows = exportState.lineItems.map((i) => `${csvEscape(i.description)},${i.quantity},${i.unitPrice},${i.total}`);
  const lines = [
    `vendor,${csvEscape(exportState.vendor)}`,
    `documentNumber,${csvEscape(exportState.documentNumber)}`,
    `date,${csvEscape(exportState.date)}`,
    '',
    'description,quantity,unitPrice,total',
    ...rows,
    '',
    `subtotal,${exportState.subtotal}`,
    `tax,${exportState.tax}`,
    `grandTotal,${exportState.grandTotal}`,
  ];
  downloadBlob(lines.join('\n'), 'extracted-document.csv', 'text/csv');
}

function onDateEdited() {
  const value = el<HTMLInputElement>('idp-field-date').value;
  exportState.date = value;
  const passed = !Number.isNaN(Date.parse(value));
  renderConfidence('idp-conf-date', passed ? 'high' : 'low');
  checksState = checksState.map((c) => (c.id === 'date-parseable' ? { ...c, passed } : c));
  renderChecks(checksState);
}

if (typeof document !== 'undefined') {
  const fileInput = document.getElementById('idp-file-input') as HTMLInputElement | null;
  const dropzone = document.getElementById('idp-dropzone');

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

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void handleFile(file);
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) void handleFile(file);
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.sample[data-sample]').forEach((button) => {
    button.addEventListener('click', () => {
      const sample = button.dataset.sample;
      void (async () => {
        const dataUrl = await sampleToDataUrl(`/idp-samples/sample-${sample}.jpg`);
        await startExtraction(dataUrl, 'sample', `sample-${sample}.jpg`);
      })();
    });
  });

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

  document.getElementById('idp-export-json')?.addEventListener('click', exportJson);
  document.getElementById('idp-export-csv')?.addEventListener('click', exportCsv);
  document.getElementById('idp-field-date')?.addEventListener('change', onDateEdited);

  (window as unknown as { onIdpTurnstileVerified?: () => void }).onIdpTurnstileVerified = () => {
    const badge = document.getElementById('idp-verify-badge');
    if (badge) badge.hidden = false;
  };
}

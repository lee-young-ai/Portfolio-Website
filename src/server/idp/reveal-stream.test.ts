import { describe, it, expect } from 'vitest';
import { createIdpRevealStream, createIdpErrorStream } from './reveal-stream';
import type { ValidatedExtraction } from './types';

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return text;
}

const VALIDATED: ValidatedExtraction = {
  result: {
    vendor: 'Acme', documentNumber: 'GRN-1', date: '2026-07-12',
    lineItems: [{ description: 'Widget', quantity: 1, unitPrice: 10, total: 10 }],
    subtotal: 10, tax: 0.6, grandTotal: 10.6,
    confidence: {
      vendor: 'high', documentNumber: 'high', date: 'high',
      lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
    },
  },
  checks: [{ id: 'line-items-sum', label: 'Line items sum to subtotal (10.00)', passed: true }],
  avgConfidenceScore: 1,
  allPassed: true,
};

describe('createIdpRevealStream', () => {
  it('emits a summary event, then one event per field, then done and [DONE]', async () => {
    const text = await readAll(createIdpRevealStream(VALIDATED, 0));
    expect(text).toContain('"field":"summary"');
    expect(text).toContain('"fieldsCount":7');
    expect(text).toContain('"lineItemCount":1');
    expect(text).toContain('"avgConfidencePercent":100');
    expect(text).toContain('"field":"vendor"');
    expect(text).toContain('"field":"documentNumber"');
    expect(text).toContain('"field":"date"');
    expect(text).toContain('"field":"lineItems"');
    expect(text).toContain('"field":"totals"');
    expect(text).toContain('"field":"checks"');
    expect(text).toContain('"done":true');
    expect(text).toContain('data: [DONE]');

    // Verify events appear in the correct order
    const summaryIndex = text.indexOf('"field":"summary"');
    const vendorIndex = text.indexOf('"field":"vendor"');
    const documentNumberIndex = text.indexOf('"field":"documentNumber"');
    const dateIndex = text.indexOf('"field":"date"');
    const lineItemsIndex = text.indexOf('"field":"lineItems"');
    const totalsIndex = text.indexOf('"field":"totals"');
    const checksIndex = text.indexOf('"field":"checks"');
    const doneIndex = text.indexOf('"done":true');

    expect(summaryIndex).toBeLessThan(vendorIndex);
    expect(vendorIndex).toBeLessThan(documentNumberIndex);
    expect(documentNumberIndex).toBeLessThan(dateIndex);
    expect(dateIndex).toBeLessThan(lineItemsIndex);
    expect(lineItemsIndex).toBeLessThan(totalsIndex);
    expect(totalsIndex).toBeLessThan(checksIndex);
    expect(checksIndex).toBeLessThan(doneIndex);
  });
});

describe('createIdpErrorStream', () => {
  it('emits a single done event carrying the error message, then [DONE]', async () => {
    const text = await readAll(createIdpErrorStream('nope'));
    expect(text).toContain('"done":true');
    expect(text).toContain('"error":"nope"');
    expect(text).toContain('data: [DONE]');
  });
});

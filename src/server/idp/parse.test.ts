import { describe, it, expect } from 'vitest';
import { parseExtraction } from './parse';
import type { ExtractionResult } from './types';

const VALID: ExtractionResult = {
  vendor: 'Sunrise Trading Sdn Bhd',
  documentNumber: 'GRN-88213',
  date: '2026-07-12',
  lineItems: [{ description: 'Steel brackets', quantity: 40, unitPrice: 2.5, total: 100 }],
  subtotal: 100,
  tax: 6,
  grandTotal: 106,
  confidence: {
    vendor: 'high', documentNumber: 'high', date: 'high',
    lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
  },
};

describe('parseExtraction', () => {
  it('parses a plain JSON object response', () => {
    expect(parseExtraction(JSON.stringify(VALID))).toEqual(VALID);
  });

  it('parses JSON wrapped in a markdown code fence', () => {
    const text = 'Here you go:\n```json\n' + JSON.stringify(VALID) + '\n```';
    expect(parseExtraction(text)).toEqual(VALID);
  });

  it('parses JSON with surrounding prose and no code fence', () => {
    const text = 'Sure, here is the JSON: ' + JSON.stringify(VALID) + ' Let me know if you need more.';
    expect(parseExtraction(text)).toEqual(VALID);
  });

  it('throws when the text contains no JSON object', () => {
    expect(() => parseExtraction('I could not read this document.')).toThrow();
  });

  it('throws when required fields are missing', () => {
    expect(() => parseExtraction(JSON.stringify({ vendor: 'Acme' }))).toThrow();
  });
});

import { describe, it, expect } from 'vitest';
import { validateExtraction } from './validate';
import type { ExtractionResult } from './types';

function makeResult(overrides: Partial<ExtractionResult> = {}): ExtractionResult {
  return {
    vendor: 'Sunrise Trading Sdn Bhd',
    documentNumber: 'GRN-88213',
    date: '2026-07-12',
    lineItems: [
      { description: 'Steel brackets', quantity: 40, unitPrice: 2.5, total: 100 },
      { description: 'Cable ties', quantity: 12, unitPrice: 4.2, total: 50.4 },
    ],
    subtotal: 150.4,
    tax: 9.02,
    grandTotal: 159.42,
    confidence: {
      vendor: 'high', documentNumber: 'high', date: 'high',
      lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
    },
    ...overrides,
  };
}

describe('validateExtraction', () => {
  it('passes all checks and keeps original confidence when totals reconcile and date is valid', () => {
    const validated = validateExtraction(makeResult());
    expect(validated.allPassed).toBe(true);
    expect(validated.checks.every((c) => c.passed)).toBe(true);
    expect(validated.result.confidence).toEqual(makeResult().confidence);
  });

  it('fails the line-items-sum check and downgrades lineItems confidence when totals do not match', () => {
    const validated = validateExtraction(makeResult({ subtotal: 999 }));
    expect(validated.checks.find((c) => c.id === 'line-items-sum')?.passed).toBe(false);
    expect(validated.result.confidence.lineItems).toBe('low');
    expect(validated.allPassed).toBe(false);
  });

  it('fails the grand-total-reconciles check and downgrades grandTotal confidence on mismatch', () => {
    const validated = validateExtraction(makeResult({ grandTotal: 1 }));
    expect(validated.checks.find((c) => c.id === 'grand-total-reconciles')?.passed).toBe(false);
    expect(validated.result.confidence.grandTotal).toBe('low');
  });

  it('fails the date-parseable check and downgrades date confidence for an ambiguous date', () => {
    const validated = validateExtraction(makeResult({ date: 'not-a-date' }));
    expect(validated.checks.find((c) => c.id === 'date-parseable')?.passed).toBe(false);
    expect(validated.result.confidence.date).toBe('low');
  });

  it('fails the document-number-present check for a blank document number', () => {
    const validated = validateExtraction(makeResult({ documentNumber: '   ' }));
    expect(validated.checks.find((c) => c.id === 'document-number-present')?.passed).toBe(false);
    expect(validated.result.confidence.documentNumber).toBe('low');
  });

  it('computes avgConfidenceScore as the mean of high=1/medium=0.5/low=0 across all confidence fields', () => {
    const validated = validateExtraction(
      makeResult({
        confidence: {
          vendor: 'high', documentNumber: 'high', date: 'medium',
          lineItems: 'high', subtotal: 'high', tax: 'low', grandTotal: 'high',
        },
      })
    );
    expect(validated.avgConfidenceScore).toBeCloseTo(5.5 / 7, 5);
  });
});

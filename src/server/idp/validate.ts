import type { Confidence, ExtractionResult, ValidatedExtraction, ValidationCheck } from './types';

const CONFIDENCE_SCORE: Record<Confidence, number> = { high: 1, medium: 0.5, low: 0 };
const ROUNDING_TOLERANCE = 0.01;

function sumLineItems(result: ExtractionResult): number {
  return result.lineItems.reduce((sum, item) => sum + item.total, 0);
}

function isParseableDate(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

export function validateExtraction(result: ExtractionResult): ValidatedExtraction {
  const checks: ValidationCheck[] = [];
  const confidence = { ...result.confidence };

  const subtotalMatches = Math.abs(sumLineItems(result) - result.subtotal) <= ROUNDING_TOLERANCE;
  checks.push({
    id: 'line-items-sum',
    label: `Line items sum to subtotal (${result.subtotal.toFixed(2)})`,
    passed: subtotalMatches,
  });
  if (!subtotalMatches) confidence.lineItems = 'low';

  const grandTotalMatches = Math.abs(result.subtotal + result.tax - result.grandTotal) <= ROUNDING_TOLERANCE;
  checks.push({
    id: 'grand-total-reconciles',
    label: 'Subtotal + tax reconciles with grand total',
    passed: grandTotalMatches,
  });
  if (!grandTotalMatches) confidence.grandTotal = 'low';

  const dateOk = isParseableDate(result.date);
  checks.push({ id: 'date-parseable', label: 'Date is parseable and unambiguous', passed: dateOk });
  if (!dateOk) confidence.date = 'low';

  const docNumberOk = result.documentNumber.trim().length > 0;
  checks.push({ id: 'document-number-present', label: 'Document number present', passed: docNumberOk });
  if (!docNumberOk) confidence.documentNumber = 'low';

  const confidenceValues = Object.values(confidence);
  const avgConfidenceScore = confidenceValues.reduce((sum, c) => sum + CONFIDENCE_SCORE[c], 0) / confidenceValues.length;

  return {
    result: { ...result, confidence },
    checks,
    avgConfidenceScore,
    allPassed: checks.every((c) => c.passed),
  };
}

import type { ExtractionResult } from './types';

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) {
    throw new Error('No JSON object found in model output');
  }
  return text.slice(start, end + 1);
}

function isExtractionResult(value: unknown): value is ExtractionResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.vendor === 'string' &&
    typeof v.documentNumber === 'string' &&
    typeof v.date === 'string' &&
    Array.isArray(v.lineItems) &&
    typeof v.subtotal === 'number' &&
    typeof v.tax === 'number' &&
    typeof v.grandTotal === 'number' &&
    typeof v.confidence === 'object' &&
    v.confidence !== null
  );
}

export function parseExtraction(rawText: string): ExtractionResult {
  const jsonText = extractJsonBlock(rawText);
  const parsed: unknown = JSON.parse(jsonText);
  if (!isExtractionResult(parsed)) {
    throw new Error('Extraction result missing required fields');
  }
  return parsed;
}

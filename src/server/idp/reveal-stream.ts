import { sseEvent } from '../sse';
import type { ValidatedExtraction } from './types';

const DEFAULT_REVEAL_DELAY_MS = 150;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createIdpRevealStream(
  validated: ValidatedExtraction,
  delayMs: number = DEFAULT_REVEAL_DELAY_MS
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const { result, checks, avgConfidenceScore } = validated;

  const events: Record<string, unknown>[] = [
    {
      field: 'summary',
      value: {
        fieldsCount: Object.keys(result.confidence).length,
        lineItemCount: result.lineItems.length,
        avgConfidencePercent: Math.round(avgConfidenceScore * 100),
      },
    },
    { field: 'vendor', value: result.vendor, confidence: result.confidence.vendor },
    { field: 'documentNumber', value: result.documentNumber, confidence: result.confidence.documentNumber },
    { field: 'date', value: result.date, confidence: result.confidence.date },
    { field: 'lineItems', value: result.lineItems },
    { field: 'totals', value: { subtotal: result.subtotal, tax: result.tax, grandTotal: result.grandTotal } },
    { field: 'checks', value: checks },
  ];
  let index = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (index >= events.length) {
        controller.enqueue(encoder.encode(sseEvent({ done: true })));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }
      if (index > 0) await delay(delayMs);
      controller.enqueue(encoder.encode(sseEvent(events[index])));
      index++;
    },
  });
}

export function createIdpErrorStream(message: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let sent = false;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent) {
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }
      sent = true;
      controller.enqueue(encoder.encode(sseEvent({ done: true, error: message })));
    },
  });
}

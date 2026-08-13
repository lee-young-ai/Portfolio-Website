import type { D1Binding } from './types';
import { logError } from './db/error-log';

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// Cloudflare's Workers AI throws error 4006 ("...you have used up your daily
// free allocation of 10,000 neurons...") once the account-wide free-tier
// quota is exhausted for the day. This is distinct from this app's own
// per-visitor rate limits — it means every visitor is blocked until the
// quota resets at 00:00 UTC, not just this one.
export function isDailyNeuronQuotaExceeded(e: unknown): boolean {
  return errorMessage(e).includes('daily free allocation');
}

// Cloudflare Pages Functions don't support persisted Workers Logs (Workers-
// only feature) — console.error only ever reaches a live `wrangler tail`
// session. Pairing every meaningful failure with a D1 write is what actually
// makes it possible to look back at what went wrong after the fact.
export function recordError(db: D1Binding, waitUntil: (p: Promise<unknown>) => void, source: string, message: string): void {
  console.error(source, message);
  waitUntil(logError(db, source, message).catch((e) => console.error('error-log: write failed', errorMessage(e))));
}

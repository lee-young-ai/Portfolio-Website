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

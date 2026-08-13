import { describe, it, expect, vi } from 'vitest';
import { handleIdpRequest } from './idp-handler';
import type { IdpEnv } from './idp-handler';
import { minuteBucketKey } from './ratelimit';

const VALID_EXTRACTION = {
  vendor: 'Acme', documentNumber: 'GRN-1', date: '2026-07-12',
  lineItems: [{ description: 'Widget', quantity: 1, unitPrice: 10, total: 10 }],
  subtotal: 10, tax: 0.6, grandTotal: 10.6,
  confidence: {
    vendor: 'high', documentNumber: 'high', date: 'high',
    lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
  },
};

function makeEnv(
  overrides: Partial<{ aiResponse: string; turnstileOk: boolean; rateLimitOk: boolean; kvStore: Map<string, string> }> = {}
): { env: IdpEnv; dbBind: ReturnType<typeof vi.fn>; kvStore: Map<string, string> } {
  const turnstileOk = overrides.turnstileOk ?? true;
  const rateLimitOk = overrides.rateLimitOk ?? true;
  const kvStore = overrides.kvStore ?? new Map<string, string>();

  global.fetch = vi.fn().mockResolvedValue({ json: async () => ({ success: turnstileOk }) }) as unknown as typeof fetch;

  const dbRun = vi.fn().mockResolvedValue({ success: true });
  const dbBind = vi.fn().mockReturnValue({ run: dbRun });

  const env: IdpEnv = {
    AI: { run: vi.fn().mockResolvedValue({ response: overrides.aiResponse ?? JSON.stringify(VALID_EXTRACTION) }) },
    DB: { prepare: vi.fn().mockReturnValue({ bind: dbBind }) },
    RATE_LIMIT_KV: {
      get: vi.fn(async (key: string) => (rateLimitOk ? (kvStore.get(key) ?? null) : '999')),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    },
    TURNSTILE_SECRET: 'test-secret',
    AI_GATEWAY_ID: 'test-gateway',
  };
  return { env, dbBind, kvStore };
}

function makeRequest(body: Record<string, unknown>): Request {
  return new Request('https://example.com/api/idp-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = { imageDataUrl: 'data:image/jpeg;base64,ABC123', docSource: 'sample', turnstileToken: 't' };

describe('handleIdpRequest', () => {
  it('returns 400 for a missing image', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ docSource: 'sample', turnstileToken: 't' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an image that is not a data:image/ URL', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, imageDataUrl: 'not-an-image' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an oversized image', async () => {
    const { env } = makeEnv();
    const huge = 'data:image/jpeg;base64,' + 'A'.repeat(7_000_001);
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, imageDataUrl: huge }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an invalid docSource', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, docSource: 'nope' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 403 when Turnstile verification fails, and persists it to error_log via waitUntil', async () => {
    const { env } = makeEnv({ turnstileOk: false });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(403);
    expect(env.DB.prepare).toHaveBeenCalledWith('INSERT INTO error_log (source, message) VALUES (?, ?)');
    expect(waitUntil).toHaveBeenCalled();
  });

  it('returns 429 when rate limited, and logs it via waitUntil', async () => {
    const { env } = makeEnv({ rateLimitOk: false });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(429);
    expect(waitUntil).toHaveBeenCalled();
  });

  it('returns limitReached: true in the JSON body once the lifetime limit is hit (not just a plain rate-limit message), using the default limit when IDP_LIFETIME_LIMIT is unset', async () => {
    const { env } = makeEnv();
    // Default is 5, since IDP_LIFETIME_LIMIT isn't set on this env.
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => (key.startsWith('rate:lifetime:') ? '5' : (kvStore.get(key) ?? null))),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json).toEqual({
      error: "You've used all 5 free document extractions. Enjoyed it? I'd love to hear from you — whether that's about a role or anything else.",
      limitReached: true,
    });
  });

  it('honors IDP_LIFETIME_LIMIT from env instead of the default', async () => {
    const { env } = makeEnv();
    env.IDP_LIFETIME_LIMIT = '2';
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => (key.startsWith('rate:lifetime:') ? '2' : (kvStore.get(key) ?? null))),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(429);
    const json = await res.json();
    expect((json as { error: string }).error).toContain('all 2 free document extractions');
  });

  it('is not rate limited by Demo 01 agent-handler traffic already recorded against the bare IP', async () => {
    // Simulate Demo 01's agent-handler having already driven the shared IP
    // (via the un-namespaced `rate:min:<ip>:<bucket>` key) up to its own,
    // looser per-minute limit (5/min) before this visitor ever touches the
    // IDP demo. Pre-Fix, IDP's checkRateLimit call used the bare `ip` too,
    // so it would read this same key, see 5 >= its own stricter 3/min
    // limit, and 429 on the visitor's very first IDP request.
    const kvStore = new Map<string, string>();
    const now = Date.now();
    const bareIpKey = minuteBucketKey('1.2.3.4', now); // old, un-namespaced key format
    kvStore.set(bareIpKey, '5'); // Demo 01's agent-handler already incremented this to its 5/min limit

    const { env } = makeEnv({ kvStore });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);

    expect(res.status).toBe(200);
    // The bare-IP key must be untouched by the IDP handler, and a separate
    // namespaced key must exist for the IDP endpoint's own counter.
    expect(kvStore.get(bareIpKey)).toBe('5');
    expect(kvStore.get(minuteBucketKey('idp:1.2.3.4', now))).toBe('1');
  });

  it('streams a validated reveal on success and logs usage via waitUntil', async () => {
    const { env } = makeEnv();
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    const text = await res.text();
    expect(text).toContain('"field":"vendor"');
    expect(text).toContain('data: [DONE]');
    expect(waitUntil).toHaveBeenCalled();
  });

  it('streams an error event (not a 500) when the model output is unparseable, and logs the failure', async () => {
    const { env } = makeEnv({ aiResponse: 'I could not read this image.' });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Couldn't read this document");
    expect(waitUntil).toHaveBeenCalled();
  });

  it('falls back to a text-model reformat when the vision model answers in prose, and succeeds', async () => {
    const { env } = makeEnv();
    env.AI.run = vi
      .fn()
      .mockResolvedValueOnce({ response: '**Vendor:** Acme, no JSON here.' }) // vision call answers in prose
      .mockResolvedValueOnce({ response: JSON.stringify(VALID_EXTRACTION) }); // reformat call succeeds
    const waitUntil = vi.fn();

    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('"field":"vendor"');
    expect(text).not.toContain("Couldn't read this document");
    expect(env.AI.run).toHaveBeenCalledTimes(2);
  });

  it('shows the unreadable-document error when both the vision call and the reformat fallback fail to produce valid JSON', async () => {
    const { env } = makeEnv();
    env.AI.run = vi.fn().mockResolvedValue({ response: 'still not JSON, either time' });
    const waitUntil = vi.fn();

    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);

    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Couldn't read this document");
    expect(env.AI.run).toHaveBeenCalledTimes(2);
  });

  it('returns a clean 500 JSON error when the model call itself throws, and persists the real error to error_log', async () => {
    const { env } = makeEnv();
    env.AI.run = vi.fn().mockRejectedValue(new Error('boom'));
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json).toEqual({ error: 'Something went wrong. Please try again.' });
    expect(env.DB.prepare).toHaveBeenCalledWith('INSERT INTO error_log (source, message) VALUES (?, ?)');
  });

  const DAILY_QUOTA_ERROR = new Error(
    "AiError: AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage."
  );

  it('returns a distinct 503 with a friendly reset message when the vision call hits the daily Workers AI Neuron quota', async () => {
    const { env } = makeEnv();
    env.AI.run = vi.fn().mockRejectedValue(DAILY_QUOTA_ERROR);
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json).toEqual({ error: expect.stringContaining('00:00 UTC'), dailyQuotaExceeded: true });
  });

  it('streams the daily-quota message (not the generic unreadable-document one) when the reformat fallback hits the quota', async () => {
    const { env } = makeEnv();
    env.AI.run = vi
      .fn()
      .mockResolvedValueOnce({ response: '**Vendor:** Acme, no JSON here.' }) // vision call answers in prose
      .mockRejectedValueOnce(DAILY_QUOTA_ERROR); // reformat fallback hits the daily quota
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('00:00 UTC');
    expect(text).not.toContain("Couldn't read this document");
  });

  it('does not reject and logs a warning when the usage-log write itself fails', async () => {
    const { env } = makeEnv();
    env.DB.prepare = vi.fn().mockReturnValue({
      bind: vi.fn().mockReturnValue({ run: vi.fn().mockRejectedValue(new Error('db unavailable')) }),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));

    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);

    expect(res.status).toBe(200);
    await expect(Promise.all(waitUntilPromises)).resolves.toBeDefined();
    expect(consoleSpy).toHaveBeenCalledWith('idp-extract: usage log write failed', 'db unavailable');
    consoleSpy.mockRestore();
  });

  it('spends a lifetime try on a successful extraction', async () => {
    const { env } = makeEnv();
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    await Promise.all(waitUntilPromises);
    expect(res.status).toBe(200);
    expect(kvStore.get('rate:lifetime:idp:1.2.3.4')).toBe('1');
  });

  it('does NOT spend a lifetime try when the document is unreadable (parse + reformat both fail)', async () => {
    const { env } = makeEnv({ aiResponse: 'I could not read this image.' });
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));
    await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    await Promise.all(waitUntilPromises);
    expect(kvStore.get('rate:lifetime:idp:1.2.3.4')).toBeUndefined();
  });

  it('does NOT spend a lifetime try when the vision call itself throws', async () => {
    const { env } = makeEnv();
    env.AI.run = vi.fn().mockRejectedValue(new Error('boom'));
    const kvStore = new Map<string, string>();
    env.RATE_LIMIT_KV = {
      get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    };
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(500);
    expect(kvStore.get('rate:lifetime:idp:1.2.3.4')).toBeUndefined();
  });

  it('records a non-negative latency_ms on the rate-limited logging path', async () => {
    const { env, dbBind } = makeEnv({ rateLimitOk: false });
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));
    await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    await Promise.all(waitUntilPromises);
    const lastCall = dbBind.mock.calls.at(-1)!;
    expect(lastCall[6]).toEqual(expect.any(Number));
    expect(lastCall[6] as number).toBeGreaterThanOrEqual(0);
  });

  it('records a non-negative latency_ms on the success logging path', async () => {
    const { env, dbBind } = makeEnv();
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));
    await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    await Promise.all(waitUntilPromises);
    const lastCall = dbBind.mock.calls.at(-1)!;
    expect(lastCall[6]).toEqual(expect.any(Number));
    expect(lastCall[6] as number).toBeGreaterThanOrEqual(0);
  });

  it('records a non-negative latency_ms on the parse-failure logging path', async () => {
    const { env, dbBind } = makeEnv({ aiResponse: 'I could not read this image.' });
    const waitUntilPromises: Promise<unknown>[] = [];
    const waitUntil = vi.fn((p: Promise<unknown>) => waitUntilPromises.push(p));
    await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    await Promise.all(waitUntilPromises);
    const lastCall = dbBind.mock.calls.at(-1)!;
    expect(lastCall[6]).toEqual(expect.any(Number));
    expect(lastCall[6] as number).toBeGreaterThanOrEqual(0);
  });
});

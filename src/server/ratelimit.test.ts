import { describe, it, expect } from 'vitest';
import { minuteBucketKey, dayBucketKey, checkRateLimit } from './ratelimit';
import type { KvBinding } from './types';

function makeFakeKv(initial: Record<string, string> = {}): KvBinding {
  const store = new Map(Object.entries(initial));
  return {
    async get(key) {
      return store.has(key) ? store.get(key)! : null;
    },
    async put(key, value) {
      store.set(key, value);
    },
  };
}

describe('bucket keys', () => {
  it('minuteBucketKey groups timestamps within the same minute', () => {
    const a = minuteBucketKey('1.2.3.4', 1_700_000_000_000);
    const b = minuteBucketKey('1.2.3.4', 1_700_000_000_500);
    const c = minuteBucketKey('1.2.3.4', 1_700_000_060_000);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('dayBucketKey groups timestamps within the same day', () => {
    const a = dayBucketKey('1.2.3.4', 1_700_000_000_000);
    const b = dayBucketKey('1.2.3.4', 1_700_000_000_000 + 3600_000);
    expect(a).toBe(b);
  });
});

describe('checkRateLimit', () => {
  it('allows requests under both limits and increments counters', async () => {
    const kv = makeFakeKv();
    const ok = await checkRateLimit(kv, '1.2.3.4', 1_700_000_000_000, 5, 30);
    expect(ok).toBe(true);
  });

  it('blocks once the per-minute limit is reached', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const ok = await checkRateLimit(kv, '1.2.3.4', now, 5, 30);
    expect(ok).toBe(false);
  });

  it('blocks once the per-day limit is reached even if under the per-minute limit', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [dayBucketKey('1.2.3.4', now)]: '30' });
    const ok = await checkRateLimit(kv, '1.2.3.4', now, 5, 30);
    expect(ok).toBe(false);
  });

  it('tracks different IPs independently', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const ok = await checkRateLimit(kv, '5.6.7.8', now, 5, 30);
    expect(ok).toBe(true);
  });
});

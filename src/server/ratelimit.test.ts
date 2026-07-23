import { describe, it, expect } from 'vitest';
import { minuteBucketKey, lifetimeKey, checkUsageLimit, recordLifetimeUse } from './ratelimit';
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

  it('lifetimeKey is stable for a given IP regardless of time', () => {
    const a = lifetimeKey('1.2.3.4');
    const b = lifetimeKey('1.2.3.4');
    expect(a).toBe(b);
    expect(lifetimeKey('5.6.7.8')).not.toBe(a);
  });
});

describe('checkUsageLimit', () => {
  it('allows requests under both limits', async () => {
    const kv = makeFakeKv();
    const result = await checkUsageLimit(kv, '1.2.3.4', 1_700_000_000_000, 5, 3);
    expect(result).toBe('ok');
  });

  it('increments the per-minute counter eagerly, regardless of outcome', async () => {
    const kv = makeFakeKv();
    await checkUsageLimit(kv, '1.2.3.4', 1_700_000_000_000, 5, 3);
    expect(await kv.get(minuteBucketKey('1.2.3.4', 1_700_000_000_000))).toBe('1');
  });

  it('does NOT increment the lifetime counter just by checking — only recordLifetimeUse does', async () => {
    const kv = makeFakeKv();
    await checkUsageLimit(kv, '1.2.3.4', 1_700_000_000_000, 5, 3);
    expect(await kv.get(lifetimeKey('1.2.3.4'))).toBeNull();
  });

  it('returns minute-limited once the per-minute limit is reached, without touching the lifetime counter', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const result = await checkUsageLimit(kv, '1.2.3.4', now, 5, 3);
    expect(result).toBe('minute-limited');
    expect(await kv.get(lifetimeKey('1.2.3.4'))).toBeNull();
  });

  it('returns lifetime-limited once the lifetime limit is reached even if under the per-minute limit', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [lifetimeKey('1.2.3.4')]: '3' });
    const result = await checkUsageLimit(kv, '1.2.3.4', now, 5, 3);
    expect(result).toBe('lifetime-limited');
  });

  it('the lifetime limit does NOT reset when a full day passes, unlike the old daily bucket', async () => {
    const kv = makeFakeKv({ [lifetimeKey('1.2.3.4')]: '3' });
    const dayLater = 1_700_000_000_000 + 86_400_000 * 2;
    const result = await checkUsageLimit(kv, '1.2.3.4', dayLater, 5, 3);
    expect(result).toBe('lifetime-limited');
  });

  it('checking repeatedly without ever recording a use never trips the lifetime limit', async () => {
    const kv = makeFakeKv();
    const now = 1_700_000_000_000;
    const results = [];
    // Huge per-minute limit so only the lifetime check is exercised.
    for (let i = 0; i < 10; i++) {
      results.push(await checkUsageLimit(kv, '1.2.3.4', now + i, 1000, 3));
    }
    expect(results.every((r) => r === 'ok')).toBe(true);
  });

  it('tracks different IPs independently', async () => {
    const now = 1_700_000_000_000;
    const kv = makeFakeKv({ [minuteBucketKey('1.2.3.4', now)]: '5' });
    const result = await checkUsageLimit(kv, '5.6.7.8', now, 5, 3);
    expect(result).toBe('ok');
  });
});

describe('recordLifetimeUse', () => {
  it('increments the lifetime counter for that IP', async () => {
    const kv = makeFakeKv();
    await recordLifetimeUse(kv, '1.2.3.4');
    expect(await kv.get(lifetimeKey('1.2.3.4'))).toBe('1');
    await recordLifetimeUse(kv, '1.2.3.4');
    expect(await kv.get(lifetimeKey('1.2.3.4'))).toBe('2');
  });

  it('together with checkUsageLimit, allows exactly the lifetime limit of genuine uses, then blocks the next check', async () => {
    const kv = makeFakeKv();
    const now = 1_700_000_000_000;
    const results = [];
    for (let i = 0; i < 4; i++) {
      const result = await checkUsageLimit(kv, '1.2.3.4', now + i, 1000, 3);
      results.push(result);
      if (result === 'ok') await recordLifetimeUse(kv, '1.2.3.4');
    }
    expect(results).toEqual(['ok', 'ok', 'ok', 'lifetime-limited']);
  });

  it('a failed attempt (check ok, but recordLifetimeUse never called) does not count against the limit', async () => {
    const kv = makeFakeKv();
    const now = 1_700_000_000_000;
    // Simulate 5 failed attempts — each passes the check, but since none of
    // them "succeed", recordLifetimeUse is never called for them.
    for (let i = 0; i < 5; i++) {
      const result = await checkUsageLimit(kv, '1.2.3.4', now + i, 1000, 3);
      expect(result).toBe('ok');
      // (no recordLifetimeUse call — this attempt "failed")
    }
    // The visitor still has all 3 real tries available.
    const finalCheck = await checkUsageLimit(kv, '1.2.3.4', now + 100, 1000, 3);
    expect(finalCheck).toBe('ok');
  });
});

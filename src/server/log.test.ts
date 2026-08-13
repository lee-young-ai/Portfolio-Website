// src/server/log.test.ts
import { describe, it, expect, vi } from 'vitest';
import { errorMessage, isDailyNeuronQuotaExceeded, recordError } from './log';
import type { D1Binding } from './types';

describe('errorMessage', () => {
  it('returns the message from an Error instance', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
  });

  it('stringifies non-Error values', () => {
    expect(errorMessage('plain string')).toBe('plain string');
    expect(errorMessage(42)).toBe('42');
    expect(errorMessage(null)).toBe('null');
  });
});

describe('isDailyNeuronQuotaExceeded', () => {
  it('recognizes the real Workers AI error 4006 message', () => {
    const e = new Error(
      "AiError: AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage."
    );
    expect(isDailyNeuronQuotaExceeded(e)).toBe(true);
  });

  it('returns false for unrelated errors', () => {
    expect(isDailyNeuronQuotaExceeded(new Error('network timeout'))).toBe(false);
    expect(isDailyNeuronQuotaExceeded(new Error('504 Gateway Time-out'))).toBe(false);
  });
});

describe('recordError', () => {
  function fakeDb(): { db: D1Binding; run: ReturnType<typeof vi.fn> } {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const prepare = vi.fn().mockReturnValue({ bind });
    return { db: { prepare }, run };
  }

  it('logs to the console and persists the error via waitUntil, without blocking the caller', () => {
    const { db } = fakeDb();
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const waitUntil = vi.fn();

    recordError(db, waitUntil, 'agent-chat: request failed', 'boom');

    expect(consoleSpy).toHaveBeenCalledWith('agent-chat: request failed', 'boom');
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(waitUntil.mock.calls[0][0]).toBeInstanceOf(Promise);
    consoleSpy.mockRestore();
  });

  it('does not let a D1 write failure escape as an unhandled rejection', async () => {
    const run = vi.fn().mockRejectedValue(new Error('D1 unavailable'));
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let captured: Promise<unknown> | undefined;

    recordError(db, (p) => { captured = p; }, 'idp-extract: vision extraction request failed', 'boom');

    await expect(captured).resolves.toBeUndefined();
    consoleSpy.mockRestore();
  });
});

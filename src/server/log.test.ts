// src/server/log.test.ts
import { describe, it, expect } from 'vitest';
import { errorMessage, isDailyNeuronQuotaExceeded } from './log';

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

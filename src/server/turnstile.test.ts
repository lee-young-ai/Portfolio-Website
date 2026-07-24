import { describe, it, expect, vi, afterEach } from 'vitest';
import { verifyTurnstile } from './turnstile';

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

describe('verifyTurnstile', () => {
  it('returns false immediately for an empty token without calling fetch', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;
    const result = await verifyTurnstile('', 'secret', '1.2.3.4');
    expect(result).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('posts to the siteverify endpoint and returns true on success', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ json: async () => ({ success: true }) });
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await verifyTurnstile('tok-123', 'secret-abc', '1.2.3.4');

    expect(result).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: 'secret-abc', response: 'tok-123', remoteip: '1.2.3.4' }),
      })
    );
  });

  it('returns false when the verify call reports failure', async () => {
    global.fetch = vi.fn().mockResolvedValue({ json: async () => ({ success: false, 'error-codes': ['invalid-input-response'] }) }) as unknown as typeof fetch;
    const result = await verifyTurnstile('bad-token', 'secret', null);
    expect(result).toBe(false);
  });

  it('logs the real error-codes from siteverify on failure, instead of swallowing the reason', async () => {
    global.fetch = vi.fn().mockResolvedValue({ json: async () => ({ success: false, 'error-codes': ['invalid-input-secret'] }) }) as unknown as typeof fetch;
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await verifyTurnstile('some-token', 'wrong-secret', '1.2.3.4');

    expect(consoleSpy).toHaveBeenCalledWith('turnstile: siteverify rejected token', JSON.stringify(['invalid-input-secret']));
    consoleSpy.mockRestore();
  });

  it('trims whitespace from the secret and token before sending — a pasted secret with a trailing newline should still verify correctly', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ json: async () => ({ success: true }) });
    global.fetch = fetchSpy as unknown as typeof fetch;

    await verifyTurnstile(' tok-123 \n', '  secret-abc\n', '1.2.3.4');

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      expect.objectContaining({
        body: JSON.stringify({ secret: 'secret-abc', response: 'tok-123', remoteip: '1.2.3.4' }),
      })
    );
  });

  it('does not log anything on success', async () => {
    global.fetch = vi.fn().mockResolvedValue({ json: async () => ({ success: true }) }) as unknown as typeof fetch;
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await verifyTurnstile('good-token', 'secret', '1.2.3.4');

    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

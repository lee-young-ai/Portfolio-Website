import { describe, it, expect, vi } from 'vitest';
import { generateText, generateStream, embed, DEFAULT_CHAT_MODEL } from './provider';
import type { AiBinding } from '../types';

describe('generateText', () => {
  it('calls ai.run with the resolved model, messages, tools, and gateway option, normalizing tool_calls', async () => {
    const run = vi.fn().mockResolvedValue({
      response: 'hello',
      tool_calls: [{ name: 'get_contact', arguments: '{"a":1}' }],
    });
    const ai: AiBinding = { run };

    const result = await generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }], [
      { type: 'function', function: { name: 'get_contact', description: 'd', parameters: {} } },
    ]);

    expect(run).toHaveBeenCalledWith(
      DEFAULT_CHAT_MODEL,
      { messages: [{ role: 'user', content: 'hi' }], tools: [{ type: 'function', function: { name: 'get_contact', description: 'd', parameters: {} } }] },
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toEqual({ text: 'hello', toolCalls: [{ name: 'get_contact', arguments: { a: 1 } }] });
  });

  it('uses the provided model override instead of the default', async () => {
    const run = vi.fn().mockResolvedValue({ response: 'ok' });
    const ai: AiBinding = { run };
    await generateText(ai, 'gw-1', '@cf/custom/model', [{ role: 'user', content: 'hi' }]);
    expect(run).toHaveBeenCalledWith('@cf/custom/model', expect.anything(), expect.anything());
  });

  it('returns an empty toolCalls array when the model returns none', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: 'plain answer' }) };
    const result = await generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(result).toEqual({ text: 'plain answer', toolCalls: [] });
  });
});

describe('generateStream', () => {
  it('requests stream:true with a max_tokens ceiling and returns the raw stream', async () => {
    const fakeStream = new ReadableStream<Uint8Array>();
    const run = vi.fn().mockResolvedValue(fakeStream);
    const ai: AiBinding = { run };
    const result = await generateStream(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(run).toHaveBeenCalledWith(
      DEFAULT_CHAT_MODEL,
      { messages: [{ role: 'user', content: 'hi' }], stream: true, max_tokens: 700 },
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toBe(fakeStream);
  });
});

describe('retry on transient upstream failure', () => {
  it('generateText retries once after a failure and succeeds on the second attempt', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('504 upstream timeout')).mockResolvedValueOnce({ response: 'ok' });
    const ai: AiBinding = { run };
    const result = await generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ text: 'ok', toolCalls: [] });
  });

  it('logs the first attempt failure when a retry masks it from ever reaching the caller', async () => {
    // Without this, a transiently-flaky Workers AI (succeeding only on
    // retry) would be invisible even with full observability enabled —
    // the caller's own catch block never fires when the retry succeeds.
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const run = vi.fn().mockRejectedValueOnce(new Error('504 upstream timeout')).mockResolvedValueOnce({ response: 'ok' });
    const ai: AiBinding = { run };
    await generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(consoleSpy).toHaveBeenCalledWith('workers-ai: first attempt failed, retrying', '504 upstream timeout');
    consoleSpy.mockRestore();
  });

  it('generateText gives up and rethrows after a second consecutive failure', async () => {
    const run = vi.fn().mockRejectedValue(new Error('still down'));
    const ai: AiBinding = { run };
    await expect(generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }])).rejects.toThrow('still down');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('generateStream retries once after a failure and returns the stream from the second attempt', async () => {
    const fakeStream = new ReadableStream<Uint8Array>();
    const run = vi.fn().mockRejectedValueOnce(new Error('504 upstream timeout')).mockResolvedValueOnce(fakeStream);
    const ai: AiBinding = { run };
    const result = await generateStream(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(result).toBe(fakeStream);
  });

  it('treats a hung (never-resolving) call as a failure and retries, rather than waiting forever', async () => {
    vi.useFakeTimers();
    try {
      const hung = new Promise<never>(() => {});
      const run = vi.fn().mockReturnValueOnce(hung).mockResolvedValueOnce({ response: 'ok' });
      const ai: AiBinding = { run };
      const resultPromise = generateText(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
      await vi.advanceTimersByTimeAsync(20_000);
      const result = await resultPromise;
      expect(run).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ text: 'ok', toolCalls: [] });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('embed', () => {
  it('calls ai.run with the embedding model and returns the data array', async () => {
    const run = vi.fn().mockResolvedValue({ data: [[0.1, 0.2], [0.3, 0.4]] });
    const ai: AiBinding = { run };
    const result = await embed(ai, 'gw-1', ['a', 'b']);
    expect(run).toHaveBeenCalledWith('@cf/baai/bge-base-en-v1.5', { text: ['a', 'b'] }, { gateway: { id: 'gw-1' } });
    expect(result).toEqual([[0.1, 0.2], [0.3, 0.4]]);
  });
});

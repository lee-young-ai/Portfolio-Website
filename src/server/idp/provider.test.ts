import { describe, it, expect, vi } from 'vitest';
import { runVisionExtraction, reformatAsJson, DEFAULT_VISION_MODEL } from './provider';
import type { AiBinding } from '../types';

describe('runVisionExtraction', () => {
  it('calls ai.run with the resolved model, messages (incl. image), max_tokens, and gateway option', async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"vendor":"Acme"}' });
    const ai: AiBinding = { run };

    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');

    expect(run).toHaveBeenCalledWith(
      DEFAULT_VISION_MODEL,
      expect.objectContaining({ max_tokens: 1024, messages: expect.any(Array) }),
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toBe('{"vendor":"Acme"}');
  });

  it('uses a model override instead of the default', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: 'ok' }) };
    await runVisionExtraction(ai, 'gw-1', '@cf/custom/vision-model', 'data:image/jpeg;base64,ABC');
    expect(ai.run).toHaveBeenCalledWith('@cf/custom/vision-model', expect.anything(), expect.anything());
  });

  it('returns an empty string when the model returns no response field', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({}) };
    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');
    expect(result).toBe('');
  });

  it('round-trips a pre-parsed object response back to a JSON string', async () => {
    // Workers AI sometimes parses valid-JSON model output into `.response`
    // as an object rather than leaving it as a string.
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: { vendor: 'Acme' } }) };
    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');
    expect(JSON.parse(result)).toEqual({ vendor: 'Acme' });
  });
});

describe('reformatAsJson', () => {
  it('calls ai.run with the reformat model, notes-in-prompt, and gateway option', async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"vendor":"Acme"}' });
    const ai: AiBinding = { run };

    const result = await reformatAsJson(ai, 'gw-1', '**Vendor:** Acme');

    expect(run).toHaveBeenCalledWith(
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      expect.objectContaining({ max_tokens: 1024, messages: expect.any(Array) }),
      { gateway: { id: 'gw-1' } }
    );
    const promptText = run.mock.calls[0][1].messages[1].content as string;
    expect(promptText).toContain('**Vendor:** Acme');
    expect(result).toBe('{"vendor":"Acme"}');
  });

  it('round-trips a pre-parsed object response back to a JSON string', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: { vendor: 'Acme' } }) };
    const result = await reformatAsJson(ai, 'gw-1', 'notes');
    expect(JSON.parse(result)).toEqual({ vendor: 'Acme' });
  });
});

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
  it('requests stream:true and returns the raw stream', async () => {
    const fakeStream = new ReadableStream<Uint8Array>();
    const run = vi.fn().mockResolvedValue(fakeStream);
    const ai: AiBinding = { run };
    const result = await generateStream(ai, 'gw-1', undefined, [{ role: 'user', content: 'hi' }]);
    expect(run).toHaveBeenCalledWith(
      DEFAULT_CHAT_MODEL,
      { messages: [{ role: 'user', content: 'hi' }], stream: true },
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toBe(fakeStream);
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

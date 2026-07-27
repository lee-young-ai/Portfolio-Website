import { describe, it, expect } from 'vitest';
import { sseEvent, extractWorkersAiDelta, createSseStream } from './sse';

describe('sseEvent', () => {
  it('formats a JSON payload as an SSE data line', () => {
    expect(sseEvent({ delta: 'hi' })).toBe('data: {"delta":"hi"}\n\n');
  });
});

describe('extractWorkersAiDelta', () => {
  it('extracts the response field from a data: JSON line', () => {
    expect(extractWorkersAiDelta('data: {"response":"hello"}\n')).toEqual(['hello']);
  });

  it('handles multiple data: lines in one chunk', () => {
    expect(extractWorkersAiDelta('data: {"response":"a"}\ndata: {"response":"b"}\n')).toEqual(['a', 'b']);
  });

  it('ignores the [DONE] sentinel and blank lines', () => {
    expect(extractWorkersAiDelta('data: {"response":"a"}\ndata: [DONE]\n\n')).toEqual(['a']);
  });

  it('skips malformed JSON without throwing', () => {
    expect(extractWorkersAiDelta('data: not-json\ndata: {"response":"ok"}\n')).toEqual(['ok']);
  });
});

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) {
        controller.enqueue(encoder.encode(chunks[i]));
        i++;
      } else {
        controller.close();
      }
    },
  });
}

async function collectText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let out = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
  }
  return out;
}

describe('createSseStream', () => {
  it('relays extracted deltas as normalized frames and appends done+citations then [DONE]', async () => {
    const upstream = streamFromChunks(['data: {"response":"Hello ("}\n', 'data: {"response":"Finance Agent)"}\n']);
    const sse = createSseStream(upstream, extractWorkersAiDelta, { citations: ['Finance Agent'] });
    const text = await collectText(sse);
    expect(text).toBe(
      'data: {"delta":"Hello ("}\n\n' + 'data: {"delta":"Finance Agent)"}\n\n' + 'data: {"done":true,"citations":["Finance Agent"]}\n\n' + 'data: [DONE]\n\n'
    );
  });

  it('drops a retrieved source from the final citations if the generated text never actually mentions it', async () => {
    // Regression: the model can decline a question or answer without using
    // any retrieved context, but the citation chips were always showing every
    // retrieved source regardless — misleading, since the text says nothing
    // was used. Only sources the text actually names should survive.
    const upstream = streamFromChunks(['data: {"response":"I decline to answer that."}\n']);
    const sse = createSseStream(upstream, extractWorkersAiDelta, { citations: ['Finance Agent', 'About & Skills'] });
    const text = await collectText(sse);
    expect(text).toContain('"citations":[]');
  });

  it('keeps every retrieved source once the text cites anything, even an abbreviated citation that is not an exact substring of the full source name', async () => {
    // The model routinely abbreviates — e.g. citing "(Senior AI Software
    // Engineer)" for a source whose full name is "Senior AI Software
    // Engineer (SL Information System Sdn. Bhd. · 03/2026 — Present)". An
    // earlier version of this filter required an exact substring match and
    // silently wiped out this entirely legitimate citation. Presence of any
    // parenthetical is what distinguishes "cited something" from "declined".
    const upstream = streamFromChunks(['data: {"response":"He built X (Senior AI Software Engineer)."}\n']);
    const fullSourceName = 'Senior AI Software Engineer (SL Information System Sdn. Bhd. · 03/2026 — Present)';
    const sse = createSseStream(upstream, extractWorkersAiDelta, { citations: [fullSourceName, 'About & Skills'] });
    const text = await collectText(sse);
    const doneLine = text.split('\n\n').find((line) => line.includes('"done":true'))!;
    const parsed = JSON.parse(doneLine.slice('data: '.length));
    expect(parsed.citations).toEqual([fullSourceName, 'About & Skills']);
  });

  it('recovers a delta split across two chunks at a non-line boundary', async () => {
    const upstream = streamFromChunks(['data: {"resp', 'onse":"Hello"}\n']);
    const sse = createSseStream(upstream, extractWorkersAiDelta, { citations: [] });
    const text = await collectText(sse);
    expect(text).toContain('data: {"delta":"Hello"}\n\n');
  });

  it('does not hang when a complete line yields zero deltas (e.g. a standalone [DONE] chunk before EOF)', async () => {
    const upstream = streamFromChunks(['data: {"response":"hi"}\n', 'data: [DONE]\n\n']);
    const sse = createSseStream(upstream, extractWorkersAiDelta, { citations: [] });
    const text = await collectText(sse);
    expect(text).toContain('data: {"delta":"hi"}\n\n');
    expect(text).toContain('data: [DONE]\n\n');
  }, 2000);
});

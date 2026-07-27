export function sseEvent(data: unknown): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export function extractWorkersAiDelta(chunkText: string): string[] {
  const deltas: string[] = [];
  for (const line of chunkText.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const payload = trimmed.slice(5).trim();
    if (payload === '[DONE]' || payload === '') continue;
    try {
      const parsed = JSON.parse(payload);
      if (typeof parsed.response === 'string') deltas.push(parsed.response);
    } catch {
      // Non-JSON or malformed line — skip rather than crash the stream.
    }
  }
  return deltas;
}

export function createSseStream(
  upstream: ReadableStream<Uint8Array>,
  extractDelta: (chunkText: string) => string[],
  final: { citations: string[] }
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.getReader();
  let buffer = '';
  let fullText = '';

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      // Loop internally rather than returning after a partial-line read: a
      // ReadableStream's underlying source is not guaranteed to have pull()
      // re-invoked automatically just because desiredSize is still positive,
      // so we must keep draining the upstream reader ourselves until we
      // either have a complete line to emit or the upstream is done.
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer) {
            for (const delta of extractDelta(buffer)) {
              if (delta) {
                fullText += delta;
                controller.enqueue(encoder.encode(sseEvent({ delta })));
              }
            }
            buffer = '';
          }
          // A retrieved source is only a real citation if the generated text
          // actually names it — otherwise the chips mislead the reader into
          // thinking a source was used when the model declined or ignored it.
          const usedCitations = final.citations.filter((c) => fullText.includes(c));
          controller.enqueue(encoder.encode(sseEvent({ done: true, citations: usedCitations })));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const lastNewline = buffer.lastIndexOf('\n');
        if (lastNewline === -1) continue;
        const completeText = buffer.slice(0, lastNewline + 1);
        buffer = buffer.slice(lastNewline + 1);
        let enqueuedAny = false;
        for (const delta of extractDelta(completeText)) {
          if (delta) {
            fullText += delta;
            controller.enqueue(encoder.encode(sseEvent({ delta })));
            enqueuedAny = true;
          }
        }
        if (enqueuedAny) return;
        // No deltas in this complete line (e.g. a lone [DONE] sentinel or
        // blank line) — keep looping rather than returning from pull()
        // without enqueueing, which would never get re-invoked and hang.
      }
    },
  });
}

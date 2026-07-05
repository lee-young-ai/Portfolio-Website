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

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.enqueue(encoder.encode(sseEvent({ done: true, ...final })));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }
      const chunkText = decoder.decode(value, { stream: true });
      for (const delta of extractDelta(chunkText)) {
        if (delta) controller.enqueue(encoder.encode(sseEvent({ delta })));
      }
    },
  });
}

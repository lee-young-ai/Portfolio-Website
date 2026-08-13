import type { AiBinding, ChatMessage, ToolDefinition, GenerateTextResult, ToolCall } from '../types';
import { errorMessage } from '../log';

export const DEFAULT_CHAT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const EMBED_MODEL = '@cf/baai/bge-base-en-v1.5';

interface WorkersAiChatResponse {
  response?: string;
  tool_calls?: { name: string; arguments: string | Record<string, unknown> }[];
}
interface WorkersAiEmbedResponse {
  data: number[][];
}

function resolveModel(envModel: string | undefined): string {
  return envModel && envModel.trim() !== '' ? envModel : DEFAULT_CHAT_MODEL;
}

function normalizeToolCalls(raw: WorkersAiChatResponse['tool_calls']): ToolCall[] {
  if (!raw) return [];
  return raw.map((tc) => ({
    name: tc.name,
    arguments: typeof tc.arguments === 'string' ? JSON.parse(tc.arguments) : tc.arguments,
  }));
}

// Workers AI intermittently times out on the 70B chat model (upstream
// InferenceUpstreamError/504) — and observed in testing, that failure mode
// can be a hang rather than a rejection, leaving the visitor staring at a
// typing indicator forever with no error. CALL_TIMEOUT_MS turns a hang into
// a fast, retryable failure; one retry then clears most transient failures
// without meaningfully changing latency on the common case.
const CALL_TIMEOUT_MS = 20_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Workers AI call timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await withTimeout(fn(), CALL_TIMEOUT_MS);
  } catch (e) {
    // If the retry below succeeds, the caller's own catch block never runs —
    // without this, a transiently-flaky Workers AI would be completely
    // invisible, even with full request logging enabled.
    console.warn('workers-ai: first attempt failed, retrying', errorMessage(e));
    return await withTimeout(fn(), CALL_TIMEOUT_MS);
  }
}

const ANSWER_MAX_TOKENS = 700;

export async function generateText(
  ai: AiBinding,
  gatewayId: string,
  model: string | undefined,
  messages: ChatMessage[],
  tools?: ToolDefinition[]
): Promise<GenerateTextResult> {
  const input: Record<string, unknown> = { messages };
  if (tools) input.tools = tools;
  const result = (await withRetry(() =>
    ai.run(resolveModel(model), input, { gateway: { id: gatewayId } })
  )) as WorkersAiChatResponse;
  return { text: result.response ?? '', toolCalls: normalizeToolCalls(result.tool_calls) };
}

export async function generateStream(
  ai: AiBinding,
  gatewayId: string,
  model: string | undefined,
  messages: ChatMessage[]
): Promise<ReadableStream<Uint8Array>> {
  const result = await withRetry(() =>
    ai.run(resolveModel(model), { messages, stream: true, max_tokens: ANSWER_MAX_TOKENS }, { gateway: { id: gatewayId } })
  );
  return result as ReadableStream<Uint8Array>;
}

export async function embed(ai: AiBinding, gatewayId: string, texts: string[]): Promise<number[][]> {
  const result = (await ai.run(EMBED_MODEL, { text: texts }, { gateway: { id: gatewayId } })) as WorkersAiEmbedResponse;
  return result.data;
}

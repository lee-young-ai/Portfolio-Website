import type { AiBinding, ChatMessage, ToolDefinition, GenerateTextResult, ToolCall } from '../types';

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

export async function generateText(
  ai: AiBinding,
  gatewayId: string,
  model: string | undefined,
  messages: ChatMessage[],
  tools?: ToolDefinition[]
): Promise<GenerateTextResult> {
  const input: Record<string, unknown> = { messages };
  if (tools) input.tools = tools;
  const result = (await ai.run(resolveModel(model), input, { gateway: { id: gatewayId } })) as WorkersAiChatResponse;
  return { text: result.response ?? '', toolCalls: normalizeToolCalls(result.tool_calls) };
}

export async function generateStream(
  ai: AiBinding,
  gatewayId: string,
  model: string | undefined,
  messages: ChatMessage[]
): Promise<ReadableStream<Uint8Array>> {
  const result = await ai.run(resolveModel(model), { messages, stream: true }, { gateway: { id: gatewayId } });
  return result as ReadableStream<Uint8Array>;
}

export async function embed(ai: AiBinding, gatewayId: string, texts: string[]): Promise<number[][]> {
  const result = (await ai.run(EMBED_MODEL, { text: texts }, { gateway: { id: gatewayId } })) as WorkersAiEmbedResponse;
  return result.data;
}

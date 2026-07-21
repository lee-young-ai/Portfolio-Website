import type { AiBinding } from '../types';
import { buildExtractionMessages, buildReformatMessages } from './prompts';

export const DEFAULT_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
// Used only for the reformat fallback (see reformatAsJson) — the same text
// model Demo 01's chat already relies on, which follows strict-JSON/tool
// instructions far more reliably than the vision model does.
const REFORMAT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const MAX_TOKENS = 1024;

interface WorkersAiChatResponse {
  response?: unknown;
}

function resolveModel(envModel: string | undefined): string {
  return envModel && envModel.trim() !== '' ? envModel : DEFAULT_VISION_MODEL;
}

// Workers AI sometimes pre-parses valid-JSON model output into `.response`
// as an object instead of a string. Round-trip it back to text either way
// so callers can always run the same JSON-extraction logic on a string.
function extractResponseText(result: WorkersAiChatResponse): string {
  const { response } = result;
  if (typeof response === 'string') return response;
  if (response && typeof response === 'object') return JSON.stringify(response);
  return '';
}

export async function runVisionExtraction(
  ai: AiBinding,
  gatewayId: string,
  model: string | undefined,
  imageDataUrl: string
): Promise<string> {
  const messages = buildExtractionMessages(imageDataUrl);
  const result = (await ai.run(
    resolveModel(model),
    { messages, max_tokens: MAX_TOKENS },
    { gateway: { id: gatewayId } }
  )) as WorkersAiChatResponse;
  return extractResponseText(result);
}

// The vision model occasionally answers in prose/markdown instead of JSON
// on documents with several line items, despite the instruction to only
// output JSON. Rather than re-analyzing the image (slower, and no more
// likely to follow the instruction the second time), this asks a text
// model to reformat the vision model's own notes into the required shape.
// Verified empirically: 0/16 -> 16/16 successful parses on two real
// multi-line invoices/POs that previously needed 7-9 raw retries each.
export async function reformatAsJson(ai: AiBinding, gatewayId: string, rawText: string): Promise<string> {
  const messages = buildReformatMessages(rawText);
  const result = (await ai.run(
    REFORMAT_MODEL,
    { messages, max_tokens: MAX_TOKENS },
    { gateway: { id: gatewayId } }
  )) as WorkersAiChatResponse;
  return extractResponseText(result);
}

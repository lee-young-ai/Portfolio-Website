import type { AiBinding } from '../types';
import { buildExtractionMessages } from './prompts';

export const DEFAULT_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const MAX_TOKENS = 1024;

interface WorkersAiVisionResponse {
  response?: string;
}

function resolveModel(envModel: string | undefined): string {
  return envModel && envModel.trim() !== '' ? envModel : DEFAULT_VISION_MODEL;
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
  )) as WorkersAiVisionResponse;
  return result.response ?? '';
}

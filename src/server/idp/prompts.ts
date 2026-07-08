export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export interface VisionMessage {
  role: 'system' | 'user';
  content: string | ContentPart[];
}

const SYSTEM_PROMPT = `You are a document-extraction engine for invoices and delivery orders. Given an image of a document, extract the following fields and return ONLY a single strict JSON object — no markdown code fences, no commentary, no explanation.

Return exactly this JSON shape:
{
  "vendor": string,
  "documentNumber": string,
  "date": string,
  "lineItems": [{ "description": string, "quantity": number, "unitPrice": number, "total": number }],
  "subtotal": number,
  "tax": number,
  "grandTotal": number,
  "confidence": {
    "vendor": "high"|"medium"|"low",
    "documentNumber": "high"|"medium"|"low",
    "date": "high"|"medium"|"low",
    "lineItems": "high"|"medium"|"low",
    "subtotal": "high"|"medium"|"low",
    "tax": "high"|"medium"|"low",
    "grandTotal": "high"|"medium"|"low"
  }
}

If a field is unreadable or ambiguous, make your best guess and mark its confidence "low". Output ONLY the JSON object, nothing else.`;

export function buildExtractionMessages(imageDataUrl: string): VisionMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Extract the structured data from this document image.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ];
}

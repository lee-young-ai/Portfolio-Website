export type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };

export interface VisionMessage {
  role: 'system' | 'user';
  content: string | ContentPart[];
}

const JSON_SHAPE = `{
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
}`;

const SYSTEM_PROMPT = `You are a document-extraction engine for invoices and delivery orders. Given an image of a document, extract the following fields and return ONLY a single strict JSON object — no markdown code fences, no commentary, no explanation.

Return exactly this JSON shape:
${JSON_SHAPE}

Important: "subtotal", "tax", and "grandTotal" are all currency AMOUNTS in the same units (e.g. 214.57), never percentages. If the document shows a tax RATE (e.g. "VAT 20%") separately from a tax AMOUNT (e.g. "Total VAT: 214.57"), use the amount — never write the rate number (like 20) into the "tax" field. If only a rate is shown and no amount, compute the amount yourself: tax = subtotal × rate.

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

// Used when the vision model answers in prose/markdown instead of JSON
// despite the instruction above — asks a text model to reformat the vision
// model's own notes rather than re-analyzing the image.
export function buildReformatMessages(rawText: string): VisionMessage[] {
  return [
    { role: 'system', content: 'You reformat text into strict JSON. Output ONLY the JSON object, no commentary, no markdown fences.' },
    {
      role: 'user',
      content: `Convert the following document-extraction notes into exactly this JSON shape (no extra text):\n${JSON_SHAPE}\n\nNotes:\n${rawText}`,
    },
  ];
}

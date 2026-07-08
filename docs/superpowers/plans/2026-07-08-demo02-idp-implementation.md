# Demo 02 IDP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire up `/demos/idp` as a live document-extraction demo: upload (or pick a sample) invoice/delivery-order image, get back structured, validated, streamed-reveal JSON — matching the approved design spec at `docs/superpowers/specs/2026-07-08-demo02-idp-design.md`.

**Architecture:** A single non-streaming Workers AI vision-model call (`@cf/meta/llama-3.2-11b-vision-instruct`) performs OCR+extraction in one shot. The server then runs synchronous cross-check validation against the parsed JSON (line-item sums, date sanity, etc.), and only then streams the validated result to the client as a sequence of named SSE "reveal" events (one per field group), giving an honest three-stage pipeline: Ingest & Read (the blocking model call) → Validate (synchronous checks) → Structured Output (the field-by-field reveal). This refines the design spec's "streamed finale" from raw token-level streaming to field-level streaming — simpler to implement/test, avoids ever showing invalid partial JSON, and lines up with the spec's stage ordering (Validate completes before Structured Output is revealed), which literal token-level streaming during generation could not honor.

**Tech Stack:** Astro 5, TypeScript, Cloudflare Pages Functions, Cloudflare Workers AI (binding `AI`), D1, KV, Vitest, Playwright.

## Global Constraints

- No self-hosted OCR, no Docker — the vision LLM does OCR+extraction in one call (spec §1, §3.4).
- v1 accepts JPG/PNG/WebP only, max 5MB; no PDF support (spec §3.3, §6).
- No server-side persistence of uploaded images — only an anonymized usage-log row (spec §3.3).
- Reuse the existing Turnstile (`src/server/turnstile.ts`) and rate-limit (`src/server/ratelimit.ts`) modules unchanged (spec §3.3).
- Colors only via CSS variables from `src/styles/tokens.css`; the IDP demo's accent is amber (matches `DemoCard slug="idp" accent="amber"` on the homepage).
- TypeScript everywhere. Vitest (`npm test`) for unit tests, Playwright (`npm run test:e2e`) for e2e, matching existing conventions in `src/server/**/*.test.ts` and `tests/e2e/*.spec.ts`.
- Extraction schema is fixed (not user-configurable) — spec §3.1.
- "Sync to ERP" stays a disabled/mock affordance — no real integration (spec §2, §6).

---

### Task 1: D1 migration + IDP usage log

**Files:**
- Create: `migrations/0002_idp_usage_log.sql`
- Create: `src/server/db/idp-usage-log.ts`
- Test: `src/server/db/idp-usage-log.test.ts`

**Interfaces:**
- Consumes: `hashIp(ip: string): Promise<string>` from `src/server/db/usage-log.ts` (already exists — reused, not duplicated).
- Produces: `logIdpUsage(db: D1Binding, entry: IdpUsageLogEntry): Promise<void>` and `interface IdpUsageLogEntry { ip: string; docSource: 'sample' | 'upload'; avgConfidence: number | null; validationPassed: boolean; rateLimited: boolean; guardrailBlocked: boolean; }` — used by Task 7's `idp-handler.ts`.

- [ ] **Step 1: Write the migration SQL**

```sql
CREATE TABLE idp_usage_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT NOT NULL,
  doc_source TEXT NOT NULL,
  avg_confidence REAL,
  validation_passed INTEGER NOT NULL DEFAULT 0,
  rate_limited INTEGER NOT NULL DEFAULT 0,
  guardrail_blocked INTEGER NOT NULL DEFAULT 0
);
```

Save as `migrations/0002_idp_usage_log.sql`.

- [ ] **Step 2: Write the failing test**

```ts
// src/server/db/idp-usage-log.test.ts
import { describe, it, expect, vi } from 'vitest';
import { logIdpUsage } from './idp-usage-log';
import { hashIp } from './usage-log';
import type { D1Binding } from '../types';

describe('logIdpUsage', () => {
  it('inserts a row with the hashed IP and provided fields', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };

    await logIdpUsage(db, {
      ip: '1.2.3.4',
      docSource: 'sample',
      avgConfidence: 0.9,
      validationPassed: true,
      rateLimited: false,
      guardrailBlocked: false,
    });

    const expectedHash = await hashIp('1.2.3.4');
    expect(bind).toHaveBeenCalledWith(expectedHash, 'sample', 0.9, 1, 0, 0);
    expect(run).toHaveBeenCalled();
  });

  it('stores a null avgConfidence and booleans as 0/1', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const bind = vi.fn().mockReturnValue({ run });
    const db: D1Binding = { prepare: vi.fn().mockReturnValue({ bind }) };

    await logIdpUsage(db, {
      ip: '1.2.3.4',
      docSource: 'upload',
      avgConfidence: null,
      validationPassed: false,
      rateLimited: true,
      guardrailBlocked: false,
    });

    expect(bind).toHaveBeenCalledWith(expect.any(String), 'upload', null, 0, 1, 0);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/server/db/idp-usage-log.test.ts`
Expected: FAIL — `Cannot find module './idp-usage-log'`

- [ ] **Step 4: Write the implementation**

```ts
// src/server/db/idp-usage-log.ts
import type { D1Binding } from '../types';
import { hashIp } from './usage-log';

export interface IdpUsageLogEntry {
  ip: string;
  docSource: 'sample' | 'upload';
  avgConfidence: number | null;
  validationPassed: boolean;
  rateLimited: boolean;
  guardrailBlocked: boolean;
}

export async function logIdpUsage(db: D1Binding, entry: IdpUsageLogEntry): Promise<void> {
  const ipHash = await hashIp(entry.ip);
  await db
    .prepare(
      'INSERT INTO idp_usage_log (ip_hash, doc_source, avg_confidence, validation_passed, rate_limited, guardrail_blocked) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(ipHash, entry.docSource, entry.avgConfidence, entry.validationPassed ? 1 : 0, entry.rateLimited ? 1 : 0, entry.guardrailBlocked ? 1 : 0)
    .run();
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/server/db/idp-usage-log.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add migrations/0002_idp_usage_log.sql src/server/db/idp-usage-log.ts src/server/db/idp-usage-log.test.ts
git commit -m "feat: add IDP usage log migration and logging module"
```

---

### Task 2: Extraction types + parser

**Files:**
- Create: `src/server/idp/types.ts`
- Create: `src/server/idp/parse.ts`
- Test: `src/server/idp/parse.test.ts`

**Interfaces:**
- Produces:
  - `type Confidence = 'high' | 'medium' | 'low'`
  - `interface LineItem { description: string; quantity: number; unitPrice: number; total: number; }`
  - `interface ExtractionConfidence { vendor: Confidence; documentNumber: Confidence; date: Confidence; lineItems: Confidence; subtotal: Confidence; tax: Confidence; grandTotal: Confidence; }`
  - `interface ExtractionResult { vendor: string; documentNumber: string; date: string; lineItems: LineItem[]; subtotal: number; tax: number; grandTotal: number; confidence: ExtractionConfidence; }`
  - `interface ValidationCheck { id: string; label: string; passed: boolean; }`
  - `interface ValidatedExtraction { result: ExtractionResult; checks: ValidationCheck[]; avgConfidenceScore: number; allPassed: boolean; }` (all from `types.ts`)
  - `parseExtraction(rawText: string): ExtractionResult` (throws `Error` if no valid JSON object matching the shape is found) — consumed by Task 7's `idp-handler.ts`.

- [ ] **Step 1: Write the types file (no test — pure type declarations)**

```ts
// src/server/idp/types.ts
export type Confidence = 'high' | 'medium' | 'low';

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ExtractionConfidence {
  vendor: Confidence;
  documentNumber: Confidence;
  date: Confidence;
  lineItems: Confidence;
  subtotal: Confidence;
  tax: Confidence;
  grandTotal: Confidence;
}

export interface ExtractionResult {
  vendor: string;
  documentNumber: string;
  date: string;
  lineItems: LineItem[];
  subtotal: number;
  tax: number;
  grandTotal: number;
  confidence: ExtractionConfidence;
}

export interface ValidationCheck {
  id: string;
  label: string;
  passed: boolean;
}

export interface ValidatedExtraction {
  result: ExtractionResult;
  checks: ValidationCheck[];
  avgConfidenceScore: number;
  allPassed: boolean;
}
```

- [ ] **Step 2: Write the failing test for the parser**

```ts
// src/server/idp/parse.test.ts
import { describe, it, expect } from 'vitest';
import { parseExtraction } from './parse';
import type { ExtractionResult } from './types';

const VALID: ExtractionResult = {
  vendor: 'Sunrise Trading Sdn Bhd',
  documentNumber: 'GRN-88213',
  date: '2026-07-12',
  lineItems: [{ description: 'Steel brackets', quantity: 40, unitPrice: 2.5, total: 100 }],
  subtotal: 100,
  tax: 6,
  grandTotal: 106,
  confidence: {
    vendor: 'high', documentNumber: 'high', date: 'high',
    lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
  },
};

describe('parseExtraction', () => {
  it('parses a plain JSON object response', () => {
    expect(parseExtraction(JSON.stringify(VALID))).toEqual(VALID);
  });

  it('parses JSON wrapped in a markdown code fence', () => {
    const text = 'Here you go:\n```json\n' + JSON.stringify(VALID) + '\n```';
    expect(parseExtraction(text)).toEqual(VALID);
  });

  it('parses JSON with surrounding prose and no code fence', () => {
    const text = 'Sure, here is the JSON: ' + JSON.stringify(VALID) + ' Let me know if you need more.';
    expect(parseExtraction(text)).toEqual(VALID);
  });

  it('throws when the text contains no JSON object', () => {
    expect(() => parseExtraction('I could not read this document.')).toThrow();
  });

  it('throws when required fields are missing', () => {
    expect(() => parseExtraction(JSON.stringify({ vendor: 'Acme' }))).toThrow();
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/server/idp/parse.test.ts`
Expected: FAIL — `Cannot find module './parse'`

- [ ] **Step 4: Write the implementation**

```ts
// src/server/idp/parse.ts
import type { ExtractionResult } from './types';

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) {
    throw new Error('No JSON object found in model output');
  }
  return text.slice(start, end + 1);
}

function isExtractionResult(value: unknown): value is ExtractionResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.vendor === 'string' &&
    typeof v.documentNumber === 'string' &&
    typeof v.date === 'string' &&
    Array.isArray(v.lineItems) &&
    typeof v.subtotal === 'number' &&
    typeof v.tax === 'number' &&
    typeof v.grandTotal === 'number' &&
    typeof v.confidence === 'object' &&
    v.confidence !== null
  );
}

export function parseExtraction(rawText: string): ExtractionResult {
  const jsonText = extractJsonBlock(rawText);
  const parsed: unknown = JSON.parse(jsonText);
  if (!isExtractionResult(parsed)) {
    throw new Error('Extraction result missing required fields');
  }
  return parsed;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/server/idp/parse.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 6: Commit**

```bash
git add src/server/idp/types.ts src/server/idp/parse.ts src/server/idp/parse.test.ts
git commit -m "feat: add IDP extraction types and model-output parser"
```

---

### Task 3: Server-side validation

**Files:**
- Create: `src/server/idp/validate.ts`
- Test: `src/server/idp/validate.test.ts`

**Interfaces:**
- Consumes: `ExtractionResult`, `ValidatedExtraction`, `ValidationCheck`, `Confidence` from `./types` (Task 2).
- Produces: `validateExtraction(result: ExtractionResult): ValidatedExtraction` — consumed by Task 7's `idp-handler.ts`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/idp/validate.test.ts
import { describe, it, expect } from 'vitest';
import { validateExtraction } from './validate';
import type { ExtractionResult } from './types';

function makeResult(overrides: Partial<ExtractionResult> = {}): ExtractionResult {
  return {
    vendor: 'Sunrise Trading Sdn Bhd',
    documentNumber: 'GRN-88213',
    date: '2026-07-12',
    lineItems: [
      { description: 'Steel brackets', quantity: 40, unitPrice: 2.5, total: 100 },
      { description: 'Cable ties', quantity: 12, unitPrice: 4.2, total: 50.4 },
    ],
    subtotal: 150.4,
    tax: 9.02,
    grandTotal: 159.42,
    confidence: {
      vendor: 'high', documentNumber: 'high', date: 'high',
      lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
    },
    ...overrides,
  };
}

describe('validateExtraction', () => {
  it('passes all checks and keeps original confidence when totals reconcile and date is valid', () => {
    const validated = validateExtraction(makeResult());
    expect(validated.allPassed).toBe(true);
    expect(validated.checks.every((c) => c.passed)).toBe(true);
    expect(validated.result.confidence).toEqual(makeResult().confidence);
  });

  it('fails the line-items-sum check and downgrades lineItems confidence when totals do not match', () => {
    const validated = validateExtraction(makeResult({ subtotal: 999 }));
    expect(validated.checks.find((c) => c.id === 'line-items-sum')?.passed).toBe(false);
    expect(validated.result.confidence.lineItems).toBe('low');
    expect(validated.allPassed).toBe(false);
  });

  it('fails the grand-total-reconciles check and downgrades grandTotal confidence on mismatch', () => {
    const validated = validateExtraction(makeResult({ grandTotal: 1 }));
    expect(validated.checks.find((c) => c.id === 'grand-total-reconciles')?.passed).toBe(false);
    expect(validated.result.confidence.grandTotal).toBe('low');
  });

  it('fails the date-parseable check and downgrades date confidence for an ambiguous date', () => {
    const validated = validateExtraction(makeResult({ date: 'not-a-date' }));
    expect(validated.checks.find((c) => c.id === 'date-parseable')?.passed).toBe(false);
    expect(validated.result.confidence.date).toBe('low');
  });

  it('fails the document-number-present check for a blank document number', () => {
    const validated = validateExtraction(makeResult({ documentNumber: '   ' }));
    expect(validated.checks.find((c) => c.id === 'document-number-present')?.passed).toBe(false);
    expect(validated.result.confidence.documentNumber).toBe('low');
  });

  it('computes avgConfidenceScore as the mean of high=1/medium=0.5/low=0 across all confidence fields', () => {
    const validated = validateExtraction(
      makeResult({
        confidence: {
          vendor: 'high', documentNumber: 'high', date: 'medium',
          lineItems: 'high', subtotal: 'high', tax: 'low', grandTotal: 'high',
        },
      })
    );
    expect(validated.avgConfidenceScore).toBeCloseTo(5.5 / 7, 5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp/validate.test.ts`
Expected: FAIL — `Cannot find module './validate'`

- [ ] **Step 3: Write the implementation**

```ts
// src/server/idp/validate.ts
import type { Confidence, ExtractionResult, ValidatedExtraction, ValidationCheck } from './types';

const CONFIDENCE_SCORE: Record<Confidence, number> = { high: 1, medium: 0.5, low: 0 };
const ROUNDING_TOLERANCE = 0.01;

function sumLineItems(result: ExtractionResult): number {
  return result.lineItems.reduce((sum, item) => sum + item.total, 0);
}

function isParseableDate(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

export function validateExtraction(result: ExtractionResult): ValidatedExtraction {
  const checks: ValidationCheck[] = [];
  const confidence = { ...result.confidence };

  const subtotalMatches = Math.abs(sumLineItems(result) - result.subtotal) <= ROUNDING_TOLERANCE;
  checks.push({
    id: 'line-items-sum',
    label: `Line items sum to subtotal (${result.subtotal.toFixed(2)})`,
    passed: subtotalMatches,
  });
  if (!subtotalMatches) confidence.lineItems = 'low';

  const grandTotalMatches = Math.abs(result.subtotal + result.tax - result.grandTotal) <= ROUNDING_TOLERANCE;
  checks.push({
    id: 'grand-total-reconciles',
    label: 'Subtotal + tax reconciles with grand total',
    passed: grandTotalMatches,
  });
  if (!grandTotalMatches) confidence.grandTotal = 'low';

  const dateOk = isParseableDate(result.date);
  checks.push({ id: 'date-parseable', label: 'Date is parseable and unambiguous', passed: dateOk });
  if (!dateOk) confidence.date = 'low';

  const docNumberOk = result.documentNumber.trim().length > 0;
  checks.push({ id: 'document-number-present', label: 'Document number present', passed: docNumberOk });
  if (!docNumberOk) confidence.documentNumber = 'low';

  const confidenceValues = Object.values(confidence);
  const avgConfidenceScore = confidenceValues.reduce((sum, c) => sum + CONFIDENCE_SCORE[c], 0) / confidenceValues.length;

  return {
    result: { ...result, confidence },
    checks,
    avgConfidenceScore,
    allPassed: checks.every((c) => c.passed),
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp/validate.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/server/idp/validate.ts src/server/idp/validate.test.ts
git commit -m "feat: add IDP server-side validation cross-checks"
```

---

### Task 4: Extraction prompt builder

**Files:**
- Create: `src/server/idp/prompts.ts`
- Test: `src/server/idp/prompts.test.ts`

**Interfaces:**
- Produces:
  - `type ContentPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }`
  - `interface VisionMessage { role: 'system' | 'user'; content: string | ContentPart[]; }`
  - `buildExtractionMessages(imageDataUrl: string): VisionMessage[]` — consumed by Task 5's `provider.ts`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/idp/prompts.test.ts
import { describe, it, expect } from 'vitest';
import { buildExtractionMessages } from './prompts';

describe('buildExtractionMessages', () => {
  it('returns a system message describing the JSON schema, and a user message with text + image_url parts', () => {
    const messages = buildExtractionMessages('data:image/jpeg;base64,ABC123');

    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toEqual(expect.stringContaining('"vendor"'));
    expect(messages[0].content).toEqual(expect.stringContaining('"lineItems"'));

    expect(messages[1].role).toBe('user');
    const content = messages[1].content;
    if (!Array.isArray(content)) throw new Error('expected array content');
    expect(content[0]).toEqual({ type: 'text', text: expect.any(String) });
    expect(content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,ABC123' } });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp/prompts.test.ts`
Expected: FAIL — `Cannot find module './prompts'`

- [ ] **Step 3: Write the implementation**

```ts
// src/server/idp/prompts.ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp/prompts.test.ts`
Expected: PASS (1 test)

- [ ] **Step 5: Commit**

```bash
git add src/server/idp/prompts.ts src/server/idp/prompts.test.ts
git commit -m "feat: add IDP extraction prompt builder"
```

---

### Task 5: Vision model provider

**Files:**
- Create: `src/server/idp/provider.ts`
- Test: `src/server/idp/provider.test.ts`

**Interfaces:**
- Consumes: `AiBinding` from `../types` (existing); `buildExtractionMessages` from `./prompts` (Task 4).
- Produces: `runVisionExtraction(ai: AiBinding, gatewayId: string, model: string | undefined, imageDataUrl: string): Promise<string>` and `DEFAULT_VISION_MODEL` constant — consumed by Task 7's `idp-handler.ts`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/idp/provider.test.ts
import { describe, it, expect, vi } from 'vitest';
import { runVisionExtraction, DEFAULT_VISION_MODEL } from './provider';
import type { AiBinding } from '../types';

describe('runVisionExtraction', () => {
  it('calls ai.run with the resolved model, messages (incl. image), max_tokens, and gateway option', async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"vendor":"Acme"}' });
    const ai: AiBinding = { run };

    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');

    expect(run).toHaveBeenCalledWith(
      DEFAULT_VISION_MODEL,
      expect.objectContaining({ max_tokens: 1024, messages: expect.any(Array) }),
      { gateway: { id: 'gw-1' } }
    );
    expect(result).toBe('{"vendor":"Acme"}');
  });

  it('uses a model override instead of the default', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({ response: 'ok' }) };
    await runVisionExtraction(ai, 'gw-1', '@cf/custom/vision-model', 'data:image/jpeg;base64,ABC');
    expect(ai.run).toHaveBeenCalledWith('@cf/custom/vision-model', expect.anything(), expect.anything());
  });

  it('returns an empty string when the model returns no response field', async () => {
    const ai: AiBinding = { run: vi.fn().mockResolvedValue({}) };
    const result = await runVisionExtraction(ai, 'gw-1', undefined, 'data:image/jpeg;base64,ABC');
    expect(result).toBe('');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp/provider.test.ts`
Expected: FAIL — `Cannot find module './provider'`

- [ ] **Step 3: Write the implementation**

```ts
// src/server/idp/provider.ts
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
```

**Note for the implementer:** the exact model id `@cf/meta/llama-3.2-11b-vision-instruct` and its `messages`/`image_url` input shape were confirmed against the live Workers AI schema (`npx wrangler ai models schema @cf/meta/llama-3.2-11b-vision-instruct`) at plan-writing time. Re-run that command before implementing this task in case the model has been renamed or retired since — Workers AI's catalog changes over time and Cloudflare's own docs have had inconsistent examples for this specific model.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp/provider.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/server/idp/provider.ts src/server/idp/provider.test.ts
git commit -m "feat: add Workers AI vision model provider for IDP extraction"
```

---

### Task 6: Reveal stream

**Files:**
- Create: `src/server/idp/reveal-stream.ts`
- Test: `src/server/idp/reveal-stream.test.ts`

**Interfaces:**
- Consumes: `sseEvent(data: unknown): string` from `../sse` (existing); `ValidatedExtraction` from `./types` (Task 2).
- Produces: `createIdpRevealStream(validated: ValidatedExtraction, delayMs?: number): ReadableStream<Uint8Array>` and `createIdpErrorStream(message: string): ReadableStream<Uint8Array>` — consumed by Task 7's `idp-handler.ts`.

Reveal event shapes sent over the stream (for the frontend, Task 11, to consume):
- `{ field: 'summary', value: { fieldsCount: number; lineItemCount: number; avgConfidencePercent: number } }`
- `{ field: 'vendor', value: string, confidence: Confidence }`
- `{ field: 'documentNumber', value: string, confidence: Confidence }`
- `{ field: 'date', value: string, confidence: Confidence }`
- `{ field: 'lineItems', value: LineItem[] }`
- `{ field: 'totals', value: { subtotal: number; tax: number; grandTotal: number } }`
- `{ field: 'checks', value: ValidationCheck[] }`
- Final: `{ done: true }` then `data: [DONE]`
- Error variant: `{ done: true, error: string }` then `data: [DONE]`

- [ ] **Step 1: Write the failing test**

```ts
// src/server/idp/reveal-stream.test.ts
import { describe, it, expect } from 'vitest';
import { createIdpRevealStream, createIdpErrorStream } from './reveal-stream';
import type { ValidatedExtraction } from './types';

async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return text;
}

const VALIDATED: ValidatedExtraction = {
  result: {
    vendor: 'Acme', documentNumber: 'GRN-1', date: '2026-07-12',
    lineItems: [{ description: 'Widget', quantity: 1, unitPrice: 10, total: 10 }],
    subtotal: 10, tax: 0.6, grandTotal: 10.6,
    confidence: {
      vendor: 'high', documentNumber: 'high', date: 'high',
      lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
    },
  },
  checks: [{ id: 'line-items-sum', label: 'Line items sum to subtotal (10.00)', passed: true }],
  avgConfidenceScore: 1,
  allPassed: true,
};

describe('createIdpRevealStream', () => {
  it('emits a summary event, then one event per field, then done and [DONE]', async () => {
    const text = await readAll(createIdpRevealStream(VALIDATED, 0));
    expect(text).toContain('"field":"summary"');
    expect(text).toContain('"fieldsCount":7');
    expect(text).toContain('"lineItemCount":1');
    expect(text).toContain('"avgConfidencePercent":100');
    expect(text).toContain('"field":"vendor"');
    expect(text).toContain('"field":"documentNumber"');
    expect(text).toContain('"field":"date"');
    expect(text).toContain('"field":"lineItems"');
    expect(text).toContain('"field":"totals"');
    expect(text).toContain('"field":"checks"');
    expect(text).toContain('"done":true');
    expect(text).toContain('data: [DONE]');
  });
});

describe('createIdpErrorStream', () => {
  it('emits a single done event carrying the error message, then [DONE]', async () => {
    const text = await readAll(createIdpErrorStream('nope'));
    expect(text).toContain('"done":true');
    expect(text).toContain('"error":"nope"');
    expect(text).toContain('data: [DONE]');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp/reveal-stream.test.ts`
Expected: FAIL — `Cannot find module './reveal-stream'`

- [ ] **Step 3: Write the implementation**

```ts
// src/server/idp/reveal-stream.ts
import { sseEvent } from '../sse';
import type { ValidatedExtraction } from './types';

const DEFAULT_REVEAL_DELAY_MS = 150;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createIdpRevealStream(
  validated: ValidatedExtraction,
  delayMs: number = DEFAULT_REVEAL_DELAY_MS
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const { result, checks, avgConfidenceScore } = validated;

  const events: Record<string, unknown>[] = [
    {
      field: 'summary',
      value: {
        fieldsCount: Object.keys(result.confidence).length,
        lineItemCount: result.lineItems.length,
        avgConfidencePercent: Math.round(avgConfidenceScore * 100),
      },
    },
    { field: 'vendor', value: result.vendor, confidence: result.confidence.vendor },
    { field: 'documentNumber', value: result.documentNumber, confidence: result.confidence.documentNumber },
    { field: 'date', value: result.date, confidence: result.confidence.date },
    { field: 'lineItems', value: result.lineItems },
    { field: 'totals', value: { subtotal: result.subtotal, tax: result.tax, grandTotal: result.grandTotal } },
    { field: 'checks', value: checks },
  ];
  let index = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (index >= events.length) {
        controller.enqueue(encoder.encode(sseEvent({ done: true })));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }
      if (index > 0) await delay(delayMs);
      controller.enqueue(encoder.encode(sseEvent(events[index])));
      index++;
    },
  });
}

export function createIdpErrorStream(message: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let sent = false;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent) {
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
        return;
      }
      sent = true;
      controller.enqueue(encoder.encode(sseEvent({ done: true, error: message })));
    },
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp/reveal-stream.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add src/server/idp/reveal-stream.ts src/server/idp/reveal-stream.test.ts
git commit -m "feat: add IDP field-by-field SSE reveal stream"
```

---

### Task 7: Request handler + Pages Function adapter

**Files:**
- Create: `src/server/idp-handler.ts`
- Create: `functions/api/idp-extract.ts`
- Test: `src/server/idp-handler.test.ts`

**Interfaces:**
- Consumes: `AiBinding`, `D1Binding`, `KvBinding` from `./types`; `checkRateLimit` from `./ratelimit`; `verifyTurnstile` from `./turnstile`; `logIdpUsage`/`IdpUsageLogEntry` from `./db/idp-usage-log` (Task 1); `runVisionExtraction` from `./idp/provider` (Task 5); `parseExtraction` from `./idp/parse` (Task 2); `validateExtraction` from `./idp/validate` (Task 3); `createIdpRevealStream`/`createIdpErrorStream` from `./idp/reveal-stream` (Task 6).
- Produces: `interface IdpEnv { AI: AiBinding; DB: D1Binding; RATE_LIMIT_KV: KvBinding; TURNSTILE_SECRET: string; AI_GATEWAY_ID: string; IDP_VISION_MODEL?: string; }`, `interface IdpRequestBody { imageDataUrl: string; docSource: 'sample' | 'upload'; turnstileToken: string; }`, `handleIdpRequest(request: Request, env: IdpEnv, waitUntil: (p: Promise<unknown>) => void): Promise<Response>` — this is what Cloudflare's routing calls via `functions/api/idp-extract.ts`, and what Task 11's client script POSTs to at `/api/idp-extract`.

- [ ] **Step 1: Write the failing test**

```ts
// src/server/idp-handler.test.ts
import { describe, it, expect, vi } from 'vitest';
import { handleIdpRequest } from './idp-handler';
import type { IdpEnv } from './idp-handler';

const VALID_EXTRACTION = {
  vendor: 'Acme', documentNumber: 'GRN-1', date: '2026-07-12',
  lineItems: [{ description: 'Widget', quantity: 1, unitPrice: 10, total: 10 }],
  subtotal: 10, tax: 0.6, grandTotal: 10.6,
  confidence: {
    vendor: 'high', documentNumber: 'high', date: 'high',
    lineItems: 'high', subtotal: 'high', tax: 'high', grandTotal: 'high',
  },
};

function makeEnv(
  overrides: Partial<{ aiResponse: string; turnstileOk: boolean; rateLimitOk: boolean }> = {}
): { env: IdpEnv; dbBind: ReturnType<typeof vi.fn> } {
  const turnstileOk = overrides.turnstileOk ?? true;
  const rateLimitOk = overrides.rateLimitOk ?? true;
  const kvStore = new Map<string, string>();

  global.fetch = vi.fn().mockResolvedValue({ json: async () => ({ success: turnstileOk }) }) as unknown as typeof fetch;

  const dbRun = vi.fn().mockResolvedValue({ success: true });
  const dbBind = vi.fn().mockReturnValue({ run: dbRun });

  const env: IdpEnv = {
    AI: { run: vi.fn().mockResolvedValue({ response: overrides.aiResponse ?? JSON.stringify(VALID_EXTRACTION) }) },
    DB: { prepare: vi.fn().mockReturnValue({ bind: dbBind }) },
    RATE_LIMIT_KV: {
      get: vi.fn(async (key: string) => (rateLimitOk ? (kvStore.get(key) ?? null) : '999')),
      put: vi.fn(async (key: string, value: string) => {
        kvStore.set(key, value);
      }),
    },
    TURNSTILE_SECRET: 'test-secret',
    AI_GATEWAY_ID: 'test-gateway',
  };
  return { env, dbBind };
}

function makeRequest(body: Record<string, unknown>): Request {
  return new Request('https://example.com/api/idp-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = { imageDataUrl: 'data:image/jpeg;base64,ABC123', docSource: 'sample', turnstileToken: 't' };

describe('handleIdpRequest', () => {
  it('returns 400 for a missing image', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ docSource: 'sample', turnstileToken: 't' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an image that is not a data:image/ URL', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, imageDataUrl: 'not-an-image' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an oversized image', async () => {
    const { env } = makeEnv();
    const huge = 'data:image/jpeg;base64,' + 'A'.repeat(7_000_001);
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, imageDataUrl: huge }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 400 for an invalid docSource', async () => {
    const { env } = makeEnv();
    const res = await handleIdpRequest(makeRequest({ ...VALID_BODY, docSource: 'nope' }), env, vi.fn());
    expect(res.status).toBe(400);
  });

  it('returns 403 when Turnstile verification fails', async () => {
    const { env } = makeEnv({ turnstileOk: false });
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(403);
  });

  it('returns 429 when rate limited, and logs it via waitUntil', async () => {
    const { env } = makeEnv({ rateLimitOk: false });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(429);
    expect(waitUntil).toHaveBeenCalled();
  });

  it('streams a validated reveal on success and logs usage via waitUntil', async () => {
    const { env } = makeEnv();
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    const text = await res.text();
    expect(text).toContain('"field":"vendor"');
    expect(text).toContain('data: [DONE]');
    expect(waitUntil).toHaveBeenCalled();
  });

  it('streams an error event (not a 500) when the model output is unparseable, and logs the failure', async () => {
    const { env } = makeEnv({ aiResponse: 'I could not read this image.' });
    const waitUntil = vi.fn();
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, waitUntil);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Couldn't read this document");
    expect(waitUntil).toHaveBeenCalled();
  });

  it('returns a clean 500 JSON error when the model call itself throws', async () => {
    const { env } = makeEnv();
    env.AI.run = vi.fn().mockRejectedValue(new Error('boom'));
    const res = await handleIdpRequest(makeRequest(VALID_BODY), env, vi.fn());
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json).toEqual({ error: 'Something went wrong. Please try again.' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/server/idp-handler.test.ts`
Expected: FAIL — `Cannot find module './idp-handler'`

- [ ] **Step 3: Write the implementation**

```ts
// src/server/idp-handler.ts
import type { AiBinding, D1Binding, KvBinding } from './types';
import { checkRateLimit } from './ratelimit';
import { verifyTurnstile } from './turnstile';
import { logIdpUsage } from './db/idp-usage-log';
import { runVisionExtraction } from './idp/provider';
import { parseExtraction } from './idp/parse';
import { validateExtraction } from './idp/validate';
import { createIdpRevealStream, createIdpErrorStream } from './idp/reveal-stream';

export interface IdpEnv {
  AI: AiBinding;
  DB: D1Binding;
  RATE_LIMIT_KV: KvBinding;
  TURNSTILE_SECRET: string;
  AI_GATEWAY_ID: string;
  IDP_VISION_MODEL?: string;
}

export interface IdpRequestBody {
  imageDataUrl: string;
  docSource: 'sample' | 'upload';
  turnstileToken: string;
}

const RATE_LIMIT_PER_MINUTE = 3;
const RATE_LIMIT_PER_DAY = 20;
const MAX_DATA_URL_LENGTH = 7_000_000;
const UNREADABLE_MESSAGE = "Couldn't read this document — try another sample.";

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } });
}

function sseResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' },
  });
}

export async function handleIdpRequest(
  request: Request,
  env: IdpEnv,
  waitUntil: (promise: Promise<unknown>) => void
): Promise<Response> {
  let body: IdpRequestBody;
  try {
    body = (await request.json()) as IdpRequestBody;
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  if (!body.imageDataUrl || typeof body.imageDataUrl !== 'string' || !body.imageDataUrl.startsWith('data:image/')) {
    return jsonError(400, 'Missing or invalid image');
  }
  if (body.imageDataUrl.length > MAX_DATA_URL_LENGTH) {
    return jsonError(400, 'Image too large (max 5MB)');
  }
  if (body.docSource !== 'sample' && body.docSource !== 'upload') {
    return jsonError(400, 'Invalid docSource');
  }

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const now = Date.now();

  const turnstileOk = await verifyTurnstile(body.turnstileToken, env.TURNSTILE_SECRET, ip);
  if (!turnstileOk) {
    return jsonError(403, 'Verification failed');
  }

  const withinLimit = await checkRateLimit(env.RATE_LIMIT_KV, ip, now, RATE_LIMIT_PER_MINUTE, RATE_LIMIT_PER_DAY);
  if (!withinLimit) {
    waitUntil(
      logIdpUsage(env.DB, {
        ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: true, guardrailBlocked: false,
      })
    );
    return jsonError(429, 'Rate limit reached — try again shortly.');
  }

  try {
    const rawText = await runVisionExtraction(env.AI, env.AI_GATEWAY_ID, env.IDP_VISION_MODEL, body.imageDataUrl);

    try {
      const extraction = parseExtraction(rawText);
      const validated = validateExtraction(extraction);
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: validated.avgConfidenceScore,
          validationPassed: validated.allPassed, rateLimited: false, guardrailBlocked: false,
        })
      );
      return sseResponse(createIdpRevealStream(validated));
    } catch {
      waitUntil(
        logIdpUsage(env.DB, {
          ip, docSource: body.docSource, avgConfidence: null, validationPassed: false, rateLimited: false, guardrailBlocked: false,
        })
      );
      return sseResponse(createIdpErrorStream(UNREADABLE_MESSAGE));
    }
  } catch {
    return jsonError(500, 'Something went wrong. Please try again.');
  }
}
```

```ts
// functions/api/idp-extract.ts
/// <reference path="../../worker-configuration.d.ts" />
import { handleIdpRequest, type IdpEnv } from '../../src/server/idp-handler';

export const onRequestPost: PagesFunction<IdpEnv> = (ctx) =>
  handleIdpRequest(ctx.request, ctx.env, ctx.waitUntil.bind(ctx));
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/server/idp-handler.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 5: Run full unit suite and typecheck**

Run: `npm test && npm run check`
Expected: all tests pass; no new TypeScript errors.

- [ ] **Step 6: Commit**

```bash
git add src/server/idp-handler.ts src/server/idp-handler.test.ts functions/api/idp-extract.ts
git commit -m "feat: add IDP request handler and Pages Function endpoint"
```

---

### Task 8: Apply the D1 migration

**Files:** none (CLI-only task; uses `migrations/0002_idp_usage_log.sql` from Task 1)

- [ ] **Step 1: Apply locally**

Run: `npx wrangler d1 migrations apply lee-young-rag-db --local`
Expected: output confirms `0002_idp_usage_log.sql` applied (alongside the already-applied `0001_usage_log.sql`).

- [ ] **Step 2: Apply to the remote database**

Run: `npx wrangler d1 migrations apply lee-young-rag-db --remote`
Expected: same confirmation against the production D1 instance.

- [ ] **Step 3: Verify the table exists**

Run: `npx wrangler d1 execute lee-young-rag-db --local --command "SELECT name FROM sqlite_master WHERE type='table' AND name='idp_usage_log';"`
Expected: one row returned with `name: idp_usage_log`.

No commit — this is a database-state change, not a code change.

---

### Task 9: Sample document image assets

**Files:**
- Create: `public/idp-samples/sample-clean.jpg`
- Create: `public/idp-samples/sample-angled.jpg`
- Create: `public/idp-samples/sample-messy.jpg`

These are structural placeholders so the build, unit tests, and e2e tests (which mock the `/api/idp-extract` route and never actually decode the image) have real files to serve and fetch. **Before treating the demo as ready to show, replace these three files with real photographed invoice/delivery-order images** (a clean scan, an angled phone photo, a messy/handwritten note) per spec §3.2 — the manual verification in Task 13 depends on this.

- [ ] **Step 1: Generate the three placeholder JPEGs**

Run (writes a minimal valid 1x1 JPEG to all three paths):

```bash
node -e "
const fs = require('fs');
const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=', 'base64');
fs.mkdirSync('public/idp-samples', { recursive: true });
for (const name of ['sample-clean.jpg', 'sample-angled.jpg', 'sample-messy.jpg']) {
  fs.writeFileSync('public/idp-samples/' + name, jpeg);
}
console.log('wrote 3 placeholder samples');
"
```

Expected output: `wrote 3 placeholder samples`, and `public/idp-samples/` contains the three files.

- [ ] **Step 2: Commit**

```bash
git add public/idp-samples/
git commit -m "feat: add placeholder IDP sample document images"
```

---

### Task 10: IDP demo page UI

**Files:**
- Create: `src/components/IdpFlowTrace.astro`
- Create: `src/components/IdpUploadPanel.astro`
- Create: `src/components/IdpResultPanel.astro`
- Modify: `src/pages/demos/[slug].astro`

**Interfaces:**
- Produces DOM element IDs consumed by Task 11's `src/scripts/idp-demo.ts`:
  - Stages: `#idp-stage-0`, `#idp-stage-1`, `#idp-stage-2` (each toggles classes `active`/`done`)
  - Upload: `#idp-dropzone`, `#idp-file-input`, `#idp-upload-error`, buttons `.sample[data-sample="clean"|"angled"|"messy"]`
  - Result shell: `#idp-result` (hidden until first reveal event), `#idp-result-error`, `#idp-doc-name`, `#idp-doc-image`, `#idp-stat-fields`, `#idp-stat-items`, `#idp-stat-confidence`, `#idp-validated-badge`, `#idp-field-vendor`, `#idp-conf-vendor`, `#idp-field-documentNumber`, `#idp-conf-documentNumber`, `#idp-field-date` (an `<input>`), `#idp-conf-date`, `#idp-line-items` (a `<tbody>`), `#idp-subtotal`, `#idp-tax`, `#idp-grand-total`, `#idp-checks` (a `<ul>`), `#idp-export-json`, `#idp-export-csv`, `#idp-sync-erp`
  - Turnstile: a `.cf-turnstile[data-callback="onIdpTurnstileVerified"]` widget and `#idp-verify-badge`

No unit tests — these are static Astro components with no runtime logic (same convention as `AgentFlowTrace.astro`/`DemoCard.astro`, which have no test files). Verified via `npm run build` and, once Task 11/12 land, the e2e suite.

**Scope note on inline correction:** the approved mockup (spec §3.5, `result-screen-v2.html`) only demonstrated one editable field (date, the one most likely to be OCR-ambiguous). This plan implements correction for that one field only — `vendor` and `documentNumber` render as static text, not inputs. This is a deliberate scope trim to what was actually visually approved, not an oversight; widening correction to every field is a natural, easy follow-up (repeat the `#idp-field-date`/`onDateEdited` pattern from Task 11 for the other two fields) if wanted later.

- [ ] **Step 1: Create `IdpFlowTrace.astro`**

```astro
---
import { Icon } from 'astro-icon/components';
const steps = [
  { icon: 'lucide:scan-line', title: 'Ingest & Read', sub: 'vision OCR + extraction', accent: '--amber' },
  { icon: 'lucide:shield-check', title: 'Validate', sub: 'cross-checks totals & dates', accent: '--violet' },
  { icon: 'lucide:braces', title: 'Structured Output', sub: 'streamed reveal', accent: '--teal' },
];
---
<div class="trace">
  <div class="top" aria-hidden="true">
    <i style="background:var(--coral)"></i><i style="background:var(--amber)"></i><i style="background:var(--teal)"></i>
    <span class="mono t">idp_pipeline.trace</span>
  </div>
  <div class="row">
    {steps.map((s, i) => (
      <>
        <div class="step" id={`idp-stage-${i}`} style={`animation-delay:${i * 0.6}s;--pulse:var(${s.accent})`}>
          <div class="ic" style={`background:color-mix(in srgb, var(${s.accent}) 13%, transparent)`} aria-hidden="true">
            <Icon name={s.icon} width={20} height={20} />
          </div>
          <b>{s.title}</b>
          <span class="mono">{s.sub}</span>
        </div>
        {i < steps.length - 1 && (
          <span class="arrow mono" style={`color:var(${s.accent})`} aria-hidden="true">→</span>
        )}
      </>
    ))}
  </div>
</div>
<style>
  .trace{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:16px 18px;margin:24px 0;box-shadow:0 10px 26px rgba(60,45,30,.08)}
  .top{display:flex;align-items:center;gap:6px;padding-bottom:12px}
  .top i{width:9px;height:9px;border-radius:50%;display:inline-block}
  .top .t{margin-left:6px;font-size:11px;color:var(--muted)}
  .row{display:flex;align-items:flex-start}
  .step{flex:1;text-align:center;padding:8px 4px;border-radius:12px;animation:tracepulse 2.4s linear infinite;opacity:.45;transition:opacity .3s}
  .step.active,.step.done{opacity:1}
  .step .ic{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;margin:0 auto 8px}
  .step b{font-family:var(--font-head);font-size:13px;display:block}
  .step span{font-size:10px;color:var(--muted);display:block;margin-top:2px}
  .arrow{flex:0 0 auto;padding-top:22px;font-size:14px}
  @keyframes tracepulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb, var(--pulse) 0%, transparent)}50%{box-shadow:0 0 0 3px color-mix(in srgb, var(--pulse) 18%, transparent)}}
  @media(max-width:820px){
    .row{flex-wrap:wrap;gap:14px 0}
    .step{flex:0 0 50%}
    .arrow{display:none}
  }
</style>
```

- [ ] **Step 2: Create `IdpUploadPanel.astro`**

```astro
---
---
<div id="idp-upload" class="upload">
  <label for="idp-file-input" id="idp-dropzone" class="dropzone">
    <span class="dz-icon" aria-hidden="true">⬆</span>
    <span class="dz-text">Drop an invoice or delivery order image, or click to choose a file</span>
    <span class="dz-hint mono">JPG · PNG · WebP — max 5MB</span>
  </label>
  <input id="idp-file-input" type="file" accept="image/jpeg,image/png,image/webp" hidden />
  <div class="samples">
    <span class="samples-label mono">or try a sample:</span>
    <div class="sample-row">
      <button type="button" class="sample" data-sample="clean"><img src="/idp-samples/sample-clean.jpg" alt="Clean scanned delivery order sample" /><span>Clean scan</span></button>
      <button type="button" class="sample" data-sample="angled"><img src="/idp-samples/sample-angled.jpg" alt="Angled phone photo of an invoice sample" /><span>Phone photo</span></button>
      <button type="button" class="sample" data-sample="messy"><img src="/idp-samples/sample-messy.jpg" alt="Messy handwritten delivery order sample" /><span>Messy note</span></button>
    </div>
  </div>
  <p id="idp-upload-error" class="upload-error mono" hidden></p>
</div>
<style>
  .upload{margin:24px 0}
  .dropzone{display:flex;flex-direction:column;align-items:center;gap:6px;border:2px dashed var(--border);border-radius:16px;padding:28px 16px;cursor:pointer;text-align:center;transition:border-color .2s,background .2s}
  .dropzone:hover,.dropzone.dragover{border-color:var(--amber);background:color-mix(in srgb, var(--amber) 6%, transparent)}
  .dz-icon{font-size:22px}
  .dz-text{font-size:14px;color:var(--ink)}
  .dz-hint{font-size:11px;color:var(--muted)}
  .samples{margin-top:16px}
  .samples-label{font-size:11px;color:var(--muted);display:block;margin-bottom:8px}
  .sample-row{display:flex;gap:10px;flex-wrap:wrap}
  .sample{display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--card);border:1px solid var(--border);border-radius:12px;padding:8px;cursor:pointer;font-size:11px;color:var(--muted);width:100px}
  .sample:hover{border-color:var(--amber)}
  .sample img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px}
  .upload-error{color:var(--coral-text);font-size:12px;margin-top:10px}
  .upload-error[hidden]{display:none}
</style>
```

- [ ] **Step 3: Create `IdpResultPanel.astro`**

```astro
---
---
<div id="idp-result" class="result" hidden>
  <div class="summary" id="idp-summary">
    <div class="stat"><span class="n" id="idp-stat-fields">–</span><span class="l">Fields extracted</span></div>
    <div class="stat"><span class="n" id="idp-stat-items">–</span><span class="l">Line items</span></div>
    <div class="stat"><span class="n" id="idp-stat-confidence">–</span><span class="l">Avg. confidence</span></div>
    <div class="spacer"></div>
    <div class="badge-ok" id="idp-validated-badge" hidden>✓ Totals validated</div>
  </div>

  <div class="split">
    <div class="doc">
      <div class="doc-header mono" id="idp-doc-name">document</div>
      <img id="idp-doc-image" class="doc-image" alt="Uploaded document preview" />
    </div>

    <div class="fields">
      <div class="section-title">Header</div>
      <div class="row"><div><div class="label">Vendor</div><div class="value" id="idp-field-vendor">–</div></div><span class="conf" id="idp-conf-vendor"></span></div>
      <div class="row"><div><div class="label">GRN / Document No.</div><div class="value" id="idp-field-documentNumber">–</div></div><span class="conf" id="idp-conf-documentNumber"></span></div>
      <div class="row"><div><div class="label">Date</div><input class="value edit-input" id="idp-field-date" /></div><span class="conf" id="idp-conf-date"></span></div>

      <div class="section-title">Line items</div>
      <table class="table">
        <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead>
        <tbody id="idp-line-items"></tbody>
      </table>

      <div class="totals">
        <div class="total-row"><span>Subtotal</span><span id="idp-subtotal">–</span></div>
        <div class="total-row"><span>Tax</span><span id="idp-tax">–</span></div>
        <div class="total-row grand"><span>Grand Total</span><span id="idp-grand-total">–</span></div>
      </div>

      <div class="section-title">Validation checks</div>
      <ul class="checks" id="idp-checks"></ul>

      <div class="actions">
        <button type="button" class="btn" id="idp-export-json">Export JSON</button>
        <button type="button" class="btn ghost" id="idp-export-csv">Export CSV</button>
        <button type="button" class="btn disabled" id="idp-sync-erp" disabled title="Connects to SQL Accounting in the real production pipeline">Sync to ERP →</button>
      </div>
      <p class="note">Low-confidence fields are editable — correcting one re-runs validation instantly.</p>
    </div>
  </div>
</div>
<p id="idp-result-error" class="result-error mono" hidden></p>
<style>
  .result{margin:24px 0}
  .summary{display:flex;align-items:center;gap:24px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;margin-bottom:18px;flex-wrap:wrap}
  .stat{display:flex;flex-direction:column}
  .stat .n{font-size:18px;font-weight:700;font-family:var(--font-head)}
  .stat .l{font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
  .spacer{flex:1}
  .badge-ok{font-size:12px;font-weight:700;color:var(--teal-text)}
  .split{display:grid;grid-template-columns:1fr 1.15fr;gap:20px}
  @media(max-width:780px){.split{grid-template-columns:1fr}}
  .doc{background:var(--card);border:1px solid var(--border);border-radius:16px;overflow:hidden}
  .doc-header{padding:8px 14px;font-size:11px;color:var(--muted);border-bottom:1px solid var(--border);background:var(--bg2)}
  .doc-image{width:100%;aspect-ratio:3/4;object-fit:contain;background:var(--bg2)}
  .fields{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:16px 18px}
  .section-title{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:16px 0 8px}
  .section-title:first-child{margin-top:0}
  .row{display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)}
  .row:last-child{border-bottom:none}
  .label{font-size:11px;color:var(--muted)}
  .value{font-weight:600;font-size:15px;font-family:var(--font-mono)}
  .edit-input{background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:4px 8px;font-size:14px;font-weight:600;font-family:var(--font-mono);width:140px}
  .conf{font-size:10px;font-weight:700;padding:3px 8px;border-radius:100px}
  .table{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:13px}
  .table th{text-align:left;font-size:10px;text-transform:uppercase;color:var(--muted);padding:6px 8px;border-bottom:1px solid var(--border)}
  .totals{padding-top:8px}
  .total-row{display:flex;justify-content:space-between;font-size:13px;padding:3px 0;font-family:var(--font-mono)}
  .total-row.grand{font-size:16px;font-weight:700}
  .actions{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}
  .btn{background:linear-gradient(135deg,var(--coral),var(--amber));color:var(--card);border:none;padding:9px 16px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer}
  .btn.ghost{background:transparent;border:1px solid var(--border);color:var(--ink)}
  .btn.disabled{background:var(--bg2);color:var(--muted);cursor:not-allowed}
  .note{font-size:11px;color:var(--muted);margin-top:8px}
  .result-error{color:var(--coral-text);font-size:13px;margin:16px 0}
  .result-error[hidden]{display:none}

  /* :global() required: table rows and check list items are created at runtime
     via document.createElement() in idp-demo.ts, so Astro's build-time
     data-astro-cid-* scoping never applies to them (same reasoning as the
     :global() rules in [slug].astro's chat styles). */
  :global(.li-row td){padding:6px 8px;border-bottom:1px solid var(--border);font-family:var(--font-mono);font-size:12px}
  :global(.check){display:flex;gap:8px;padding:4px 0;font-size:12px;color:var(--muted)}
  :global(.check.pass::before){content:"✓";color:var(--teal-text);font-weight:700}
  :global(.check.warn::before){content:"!";color:var(--amber-text);font-weight:700}
  :global(.conf-high){background:color-mix(in srgb, var(--teal) 15%, transparent);color:var(--teal-text)}
  :global(.conf-medium){background:color-mix(in srgb, var(--amber) 18%, transparent);color:var(--amber-text)}
  :global(.conf-low){background:color-mix(in srgb, var(--coral) 15%, transparent);color:var(--coral-text)}
</style>
```

- [ ] **Step 4: Wire the new components into `src/pages/demos/[slug].astro`**

Add imports near the top (after the existing `AgentFlowTrace` import):

```astro
import IdpFlowTrace from '../../components/IdpFlowTrace.astro';
import IdpUploadPanel from '../../components/IdpUploadPanel.astro';
import IdpResultPanel from '../../components/IdpResultPanel.astro';
```

Update the `idp` demo's `status` field (it currently reads `'Coming in Phase 2.'`) to:

```ts
status: 'Live — powered by Cloudflare Workers AI vision extraction.',
```

Insert the new markup immediately after the existing `{slug === 'ask-my-agent' && <AgentFlowTrace />}` line:

```astro
{slug === 'idp' && <IdpFlowTrace />}
{slug === 'idp' && (
  <>
    <IdpUploadPanel />
    <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onIdpTurnstileVerified"></div>
    <span id="idp-verify-badge" class="verify-badge mono" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
      Verified
    </span>
    <IdpResultPanel />
  </>
)}
```

At the bottom of the file, next to the existing `{slug === 'ask-my-agent' && (...)}` script block, add:

```astro
{slug === 'idp' && (
  <>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
    <script>import '../../scripts/idp-demo.ts';</script>
  </>
)}
```

- [ ] **Step 5: Build to confirm no errors**

Run: `npm run build`
Expected: build succeeds; `/demos/idp` is generated with no errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/IdpFlowTrace.astro src/components/IdpUploadPanel.astro src/components/IdpResultPanel.astro "src/pages/demos/[slug].astro"
git commit -m "feat: build IDP demo page UI (flow trace, upload panel, result panel)"
```

---

### Task 11: Client script

**Files:**
- Create: `src/scripts/idp-demo.ts`

**Interfaces:**
- Consumes: DOM element IDs produced by Task 10; POSTs to `/api/idp-extract` with body `{ imageDataUrl: string; docSource: 'sample' | 'upload'; turnstileToken: string }` (matching `IdpRequestBody` from Task 7) and consumes the SSE reveal events produced by Task 6/7.
- No exports — same as `src/scripts/agent-chat.ts`, this is a page-entry script with side-effecting `document` event listeners, not a tested unit in isolation (tested end-to-end in Task 12).

- [ ] **Step 1: Write the implementation**

```ts
// src/scripts/idp-demo.ts
interface RevealEvent {
  field?: string;
  value?: unknown;
  confidence?: 'high' | 'medium' | 'low';
  done?: boolean;
  error?: string;
}

interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface ExportState {
  vendor: string;
  documentNumber: string;
  date: string;
  lineItems: LineItem[];
  subtotal: number;
  tax: number;
  grandTotal: number;
}

interface CheckState {
  id: string;
  label: string;
  passed: boolean;
}

const exportState: ExportState = {
  vendor: '', documentNumber: '', date: '', lineItems: [], subtotal: 0, tax: 0, grandTotal: 0,
};
let checksState: CheckState[] = [];

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function setStage(index: number, state: 'active' | 'done') {
  const stage = document.getElementById(`idp-stage-${index}`);
  if (!stage) return;
  if (state === 'done') stage.classList.remove('active');
  stage.classList.add(state);
}

function resetStages() {
  [0, 1, 2].forEach((i) => document.getElementById(`idp-stage-${i}`)?.classList.remove('active', 'done'));
}

function renderConfidence(elId: string, confidence: 'high' | 'medium' | 'low' | undefined) {
  const badge = document.getElementById(elId);
  if (!badge || !confidence) return;
  badge.textContent = confidence.toUpperCase();
  badge.className = `conf conf-${confidence}`;
}

function renderLineItems(items: LineItem[]) {
  const tbody = el<HTMLTableSectionElement>('idp-line-items');
  tbody.innerHTML = '';
  for (const item of items) {
    const tr = document.createElement('tr');
    tr.className = 'li-row';
    tr.innerHTML = `<td>${escapeHtml(item.description)}</td><td>${item.quantity}</td><td>${item.unitPrice.toFixed(2)}</td><td>${item.total.toFixed(2)}</td>`;
    tbody.appendChild(tr);
  }
}

function renderChecks(checks: CheckState[]) {
  const list = el<HTMLUListElement>('idp-checks');
  list.innerHTML = '';
  for (const check of checks) {
    const li = document.createElement('li');
    li.className = check.passed ? 'check pass' : 'check warn';
    li.textContent = check.label;
    list.appendChild(li);
  }
  const badge = document.getElementById('idp-validated-badge');
  if (badge) badge.hidden = !checks.every((c) => c.passed);
}

function resetResultPanel() {
  el<HTMLElement>('idp-result').hidden = true;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = true;
  errorBox.textContent = '';
  el<HTMLTableSectionElement>('idp-line-items').innerHTML = '';
  el<HTMLUListElement>('idp-checks').innerHTML = '';
  resetStages();
}

function showResultError(message: string) {
  el<HTMLElement>('idp-result').hidden = true;
  const errorBox = el<HTMLElement>('idp-result-error');
  errorBox.hidden = false;
  errorBox.textContent = message;
}

function handleField(event: RevealEvent) {
  if (event.field === 'summary') {
    const v = event.value as { fieldsCount: number; lineItemCount: number; avgConfidencePercent: number };
    el<HTMLElement>('idp-stat-fields').textContent = String(v.fieldsCount);
    el<HTMLElement>('idp-stat-items').textContent = String(v.lineItemCount);
    el<HTMLElement>('idp-stat-confidence').textContent = `${v.avgConfidencePercent}%`;
    el<HTMLElement>('idp-result').hidden = false;
    setStage(0, 'done');
    setStage(1, 'done');
    setStage(2, 'active');
    return;
  }
  if (event.field === 'vendor') {
    exportState.vendor = event.value as string;
    el<HTMLElement>('idp-field-vendor').textContent = exportState.vendor;
    renderConfidence('idp-conf-vendor', event.confidence);
  } else if (event.field === 'documentNumber') {
    exportState.documentNumber = event.value as string;
    el<HTMLElement>('idp-field-documentNumber').textContent = exportState.documentNumber;
    renderConfidence('idp-conf-documentNumber', event.confidence);
  } else if (event.field === 'date') {
    exportState.date = event.value as string;
    el<HTMLInputElement>('idp-field-date').value = exportState.date;
    renderConfidence('idp-conf-date', event.confidence);
  } else if (event.field === 'lineItems') {
    exportState.lineItems = event.value as LineItem[];
    renderLineItems(exportState.lineItems);
  } else if (event.field === 'totals') {
    const t = event.value as { subtotal: number; tax: number; grandTotal: number };
    exportState.subtotal = t.subtotal;
    exportState.tax = t.tax;
    exportState.grandTotal = t.grandTotal;
    el<HTMLElement>('idp-subtotal').textContent = t.subtotal.toFixed(2);
    el<HTMLElement>('idp-tax').textContent = t.tax.toFixed(2);
    el<HTMLElement>('idp-grand-total').textContent = t.grandTotal.toFixed(2);
  } else if (event.field === 'checks') {
    checksState = event.value as CheckState[];
    renderChecks(checksState);
    setStage(2, 'done');
  }
}

async function startExtraction(imageDataUrl: string, docSource: 'sample' | 'upload', docName: string) {
  resetResultPanel();
  el<HTMLImageElement>('idp-doc-image').src = imageDataUrl;
  el<HTMLElement>('idp-doc-name').textContent = docName;
  setStage(0, 'active');

  const tokenInput = document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
  const res = await fetch('/api/idp-extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl, docSource, turnstileToken: tokenInput?.value ?? '' }),
  });

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    showResultError((err as { error?: string }).error ?? 'Something went wrong. Please try again.');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const trimmed = frame.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as RevealEvent;
        if (parsed.error) {
          showResultError(parsed.error);
        } else if (parsed.field) {
          handleField(parsed);
        }
      } catch {
        // Ignore a malformed frame rather than breaking the whole render.
      }
    }
  }
}

function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Please upload a JPG, PNG, or WebP image.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Image is too large (max 5MB).';
  return null;
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not encode image'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }, 'image/jpeg', JPEG_QUALITY);
  });
}

async function sampleToDataUrl(path: string): Promise<string> {
  const res = await fetch(path);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function exportJson() {
  downloadBlob(JSON.stringify(exportState, null, 2), 'extracted-document.json', 'application/json');
}

function exportCsv() {
  const rows = exportState.lineItems.map((i) => `${csvEscape(i.description)},${i.quantity},${i.unitPrice},${i.total}`);
  const lines = [
    `vendor,${csvEscape(exportState.vendor)}`,
    `documentNumber,${csvEscape(exportState.documentNumber)}`,
    `date,${csvEscape(exportState.date)}`,
    '',
    'description,quantity,unitPrice,total',
    ...rows,
    '',
    `subtotal,${exportState.subtotal}`,
    `tax,${exportState.tax}`,
    `grandTotal,${exportState.grandTotal}`,
  ];
  downloadBlob(lines.join('\n'), 'extracted-document.csv', 'text/csv');
}

function onDateEdited() {
  const value = el<HTMLInputElement>('idp-field-date').value;
  exportState.date = value;
  const passed = !Number.isNaN(Date.parse(value));
  renderConfidence('idp-conf-date', passed ? 'high' : 'low');
  checksState = checksState.map((c) => (c.id === 'date-parseable' ? { ...c, passed } : c));
  renderChecks(checksState);
}

if (typeof document !== 'undefined') {
  const fileInput = document.getElementById('idp-file-input') as HTMLInputElement | null;
  const dropzone = document.getElementById('idp-dropzone');

  async function handleFile(file: File) {
    const error = validateFile(file);
    const errorBox = el<HTMLElement>('idp-upload-error');
    if (error) {
      errorBox.textContent = error;
      errorBox.hidden = false;
      return;
    }
    errorBox.hidden = true;
    const dataUrl = await resizeImageToDataUrl(file);
    void startExtraction(dataUrl, 'upload', file.name);
  }

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void handleFile(file);
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) void handleFile(file);
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.sample[data-sample]').forEach((button) => {
    button.addEventListener('click', () => {
      const sample = button.dataset.sample;
      void (async () => {
        const dataUrl = await sampleToDataUrl(`/idp-samples/sample-${sample}.jpg`);
        await startExtraction(dataUrl, 'sample', `sample-${sample}.jpg`);
      })();
    });
  });

  document.getElementById('idp-export-json')?.addEventListener('click', exportJson);
  document.getElementById('idp-export-csv')?.addEventListener('click', exportCsv);
  document.getElementById('idp-field-date')?.addEventListener('change', onDateEdited);

  (window as unknown as { onIdpTurnstileVerified?: () => void }).onIdpTurnstileVerified = () => {
    const badge = document.getElementById('idp-verify-badge');
    if (badge) badge.hidden = false;
  };
}
```

- [ ] **Step 2: Build to confirm no TypeScript errors**

Run: `npm run check`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add src/scripts/idp-demo.ts
git commit -m "feat: add IDP demo client script (upload, sampling, reveal rendering, export)"
```

---

### Task 12: E2E tests

**Files:**
- Create: `tests/e2e/idp-demo.spec.ts`

**Interfaces:**
- Consumes: the DOM IDs from Task 10/11 and mocks the `/api/idp-extract` route (same technique as `tests/e2e/agent-chat.spec.ts`).

- [ ] **Step 1: Write the e2e tests**

```ts
// tests/e2e/idp-demo.spec.ts
import { test, expect } from '@playwright/test';

const REVEAL_BODY =
  'data: {"field":"summary","value":{"fieldsCount":7,"lineItemCount":1,"avgConfidencePercent":100}}\n\n' +
  'data: {"field":"vendor","value":"Acme Trading","confidence":"high"}\n\n' +
  'data: {"field":"documentNumber","value":"GRN-1","confidence":"high"}\n\n' +
  'data: {"field":"date","value":"2026-07-12","confidence":"high"}\n\n' +
  'data: {"field":"lineItems","value":[{"description":"Widget","quantity":1,"unitPrice":10,"total":10}]}\n\n' +
  'data: {"field":"totals","value":{"subtotal":10,"tax":0.6,"grandTotal":10.6}}\n\n' +
  'data: {"field":"checks","value":[{"id":"line-items-sum","label":"Line items sum to subtotal (10.00)","passed":true}]}\n\n' +
  'data: {"done":true}\n\n' +
  'data: [DONE]\n\n';

test('clicking a sample document streams and renders the extracted result', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');

  await expect(page.locator('#idp-result')).toBeVisible();
  await expect(page.locator('#idp-field-vendor')).toHaveText('Acme Trading');
  await expect(page.locator('#idp-line-items tr')).toHaveCount(1);
  await expect(page.locator('#idp-checks li').first()).toContainText('Line items sum to subtotal');
});

test('shows the server error message when extraction fails', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: "data: {\"done\":true,\"error\":\"Couldn't read this document — try another sample.\"}\n\ndata: [DONE]\n\n",
    })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="messy"]');

  await expect(page.locator('#idp-result-error')).toBeVisible();
  await expect(page.locator('#idp-result-error')).toContainText("Couldn't read this document");
});

test('editing the date field re-runs the date validation check live', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-result')).toBeVisible();

  await page.fill('#idp-field-date', 'not-a-date');
  await page.locator('#idp-field-date').blur();

  await expect(page.locator('#idp-conf-date')).toHaveClass(/conf-low/);
});

test('exporting JSON triggers a file download', async ({ page }) => {
  await page.route('**/api/idp-extract', (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: REVEAL_BODY })
  );

  await page.goto('/demos/idp');
  await page.click('.sample[data-sample="clean"]');
  await expect(page.locator('#idp-result')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.click('#idp-export-json');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('extracted-document.json');
});
```

- [ ] **Step 2: Run the e2e suite**

Run: `npm run test:e2e -- idp-demo.spec.ts`
Expected: all 4 tests pass.

- [ ] **Step 3: Run the full e2e suite to confirm no regressions**

Run: `npm run test:e2e`
Expected: all tests (existing `agent-chat.spec.ts`, `site.spec.ts`, and the new `idp-demo.spec.ts`) pass.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/idp-demo.spec.ts
git commit -m "test: add e2e coverage for the IDP demo (reveal, error, correction, export)"
```

---

### Task 13: Manual verification pass

**Files:** none — this is a manual QA task, not a code change, per spec §4 ("Manual/visual" verification requirement).

- [ ] **Step 1: Replace the placeholder sample images**

Replace `public/idp-samples/sample-clean.jpg`, `sample-angled.jpg`, and `sample-messy.jpg` (created as 1x1 placeholders in Task 9) with 3 real photographed/scanned invoice or delivery-order images spanning the difficulty range described in spec §3.2.

- [ ] **Step 2: Run all 3 samples through the real Workers AI model**

Run `npm run dev` (or `wrangler pages dev` against a real `AI` binding), open `/demos/idp`, and click through all 3 sample thumbnails plus one manual upload. For each, confirm:
- extraction completes without a 500 or an unreadable-document error
- the extracted fields are reasonably accurate
- the validation checks list shows sensible pass/warn results

If JSON responses are getting truncated for documents with many line items, increase `MAX_TOKENS` in `src/server/idp/provider.ts` (currently 1024).

- [ ] **Step 3: Confirm the bounding-box-overlay decision**

The approved design (spec §3.5) called out image-overlay bounding boxes as a stretch feature contingent on the vision model reliably grounding field locations, which this plan does not implement (the shipped UI shows confidence badges in the field list only, no overlay). Decide whether to open a follow-up spec for the overlay now that the base extraction is live, or leave it deferred — either is consistent with the approved design's explicit fallback.

- [ ] **Step 4: Visual QA at desktop and mobile widths**

Check `/demos/idp` at 1280px and 375px widths: confirm the split layout reflows to a single column on mobile, the flow-trace steps reflow per `IdpFlowTrace.astro`'s existing `@media(max-width:820px)` rule, and there's no horizontal scroll introduced anywhere on the page.

No commit for this task unless step 1 or step 3 produces file changes (real sample images, or a new follow-up spec) — those changes should be committed on their own with their own descriptive messages.

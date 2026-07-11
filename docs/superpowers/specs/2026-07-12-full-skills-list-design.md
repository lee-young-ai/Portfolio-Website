# Full Skills List (Resume V4 Parity) — Design Spec

**Date:** 2026-07-12
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

A prior content-refresh pass synced most of the site with resume V4, but deliberately curated `site.ts`'s `skills` array down to 19 tags rather than listing every skill from the resume's Technical Skills section. On review, the user wants full parity: every technical skill in the resume should appear on the site, with nothing invented and nothing omitted.

**Success criteria:** every technical skill line item in the resume's Technical Skills section is represented in `site.ts`'s `skills` array (grouped, not necessarily 1 tag per item); no skill is fabricated or paraphrased into something the resume doesn't say; natural languages (English/Mandarin/Malay) are excluded per explicit user decision (out of scope — not a technical skill list item).

## 2. Scope

**In scope:** `src/site.ts`'s `skills` array only. This value flows automatically to `Experience.astro`'s skill-chip row and to Demo 01's RAG corpus (`about:skills` chunk in `src/server/corpus.ts`) with no other code changes needed.

**Explicitly out of scope (per prior clarifying question):** a Certifications & Training section, a Languages display, and a visible phone number — all declined by the user in this round.

## 3. Design

Replace `site.ts`'s `skills` array with:

```ts
skills: [
  'Gemini · GPT · Llama · Qwen', 'Agentic AI', 'RAG',
  'Vector Embeddings & Semantic Search', 'LLM Tool-Calling · Prompt Engineering',
  'IDP · Vision-LLM Extraction', 'Computer Vision', 'WebAuthn / Biometric Auth',
  'Cyclone RPA & ezIDP', 'UiPath', 'n8n', 'Activepieces', 'Dify', 'Workflow Automation',
  'Cloudflare Workers · Workers AI', 'Vectorize · D1 · KV · Turnstile', 'Serverless Architecture',
  'Claude Code', 'Antigravity · Codex',
  'Python', 'Java', 'PHP', 'JavaScript / TypeScript', 'Angular', 'Astro', 'SQL / PostgreSQL', 'Git / GitLab',
  'Playwright · Vitest', 'axe-core · TDD',
],
```

29 tags total (up from 19), grouped following the resume's own category structure (AI & ML, Automation & RPA, Cloud & Infrastructure, AI Dev Tools, Development, Testing & Quality) so related items share a chip rather than becoming 36 individual ones. Three items in the previous 19-tag list get corrected for accuracy while we're touching this array: the LLM tag gains "Llama" (the resume lists Gemini/GPT/Llama/Qwen; the old tag dropped Llama), "Cyclone RPA" becomes "Cyclone RPA & ezIDP" (the resume names the specific IDP tool this site's own Demo 02 is modeled on), and "TypeScript" becomes "JavaScript / TypeScript" (matching the resume's exact phrasing, which lists both).

Every remaining resume Technical Skills line item maps to exactly one tag above — verified item-by-item against the resume during design, not assumed.

## 4. Testing

- `npm run build` — confirms `generate:data`'s prebuild step regenerates the RAG corpus with the new skill count (29) and no errors.
- `npm test` — regression check (no server logic touched).
- Visual check: screenshot the Experience section's skill-chip row at 1280px and 375px, confirming the extra tags wrap cleanly with `flex-wrap` and don't cause horizontal overflow.
- Grep-verify `src/server/data/content.generated.json` contains a handful of the new terms (e.g. "Llama", "Vectorize", "Astro", "axe-core") to confirm RAG corpus propagation, consistent with how the prior content-refresh task verified this.

## 5. Out of scope / explicitly deferred

- Certifications & Training section (declined).
- Languages display (declined).
- Visible phone number (declined).

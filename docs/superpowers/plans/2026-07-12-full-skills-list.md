# Full Skills List (Resume V4 Parity) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand `site.ts`'s `skills` array from 19 to 29 tags so every technical skill listed in the resume is represented on the site, with three small accuracy fixes to existing tags folded in.

**Architecture:** Single-field content change. `src/components/Experience.astro` already reads `SITE.skills` directly and renders one chip per array item inside a `flex-wrap` row; `src/server/corpus.ts` already reads the same array into the RAG corpus's `about:skills` chunk. Neither file needs to change — only the array's contents.

**Tech Stack:** Astro 5, TypeScript (`as const` array literal).

## Global Constraints

- The `skills` array must be exactly the 29-item list below, in this order, with no items added, removed, or reworded beyond what's specified.
- No other field in `SITE` (name, title, email, location, linkedin, github, resumeUrl, tagline) may change.
- No changes to `Experience.astro`, `corpus.ts`, or any other file — this is a single-file, single-field change.

---

### Task 1: Expand the skills array and verify propagation

**Files:**
- Modify: `src/site.ts`

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task.
- Produces: nothing consumed elsewhere — this is the only task.

- [ ] **Step 1: Replace the `skills` line in `src/site.ts`**

Find:

```ts
  skills: ['Gemini · GPT · Qwen', 'Agentic AI', 'RAG', 'IDP', 'Computer Vision', 'WebAuthn', 'Cyclone RPA', 'UiPath', 'n8n', 'Activepieces', 'Dify', 'Python', 'Java', 'TypeScript', 'Angular', 'SQL / PostgreSQL', 'Cloudflare Workers', 'Claude Code', 'Git / GitLab'],
```

Replace with:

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

No other line in `src/site.ts` changes.

- [ ] **Step 2: Build**

Run: `npm run build`

Expected: build succeeds, 11 pages generated. The `prebuild` script's `generate:data` step must print `7 projects, 4 experience entries, 29 skills.` — if the skill count differs from 29, re-check Step 1 for a missed or duplicated item.

- [ ] **Step 3: Run the full unit test suite (regression check)**

Run: `npm test`

Expected: all existing tests still pass (105 at time of writing) — this change touches no server-side logic.

- [ ] **Step 4: Grep-verify RAG corpus propagation**

Run: `grep -o "Llama\|Vectorize\|Astro\|axe-core" src/server/data/content.generated.json`

Expected: at least one match for each of `Llama`, `Vectorize`, `Astro`, `axe-core` — confirms the new skill tags made it into the generated file `src/server/corpus.ts` reads at request time for Demo 01's chatbot.

- [ ] **Step 5: Live visual check of the skill-chip row**

Start a local preview (`npx astro preview --port <free-port>`), and using a throwaway Playwright script (outside the repo, delete when done), screenshot the Experience section's `.skills` row at 1280px and 375px. Confirm:
- All 29 chips render and wrap cleanly (no chip is cut off or overlaps another).
- Zero horizontal overflow at 375px (`document.documentElement.scrollWidth === document.documentElement.clientWidth`).

If anything looks visually broken (not just "more rows than before," which is expected and fine), note it in your task report rather than silently adjusting the array — the array's exact contents are a Global Constraint.

- [ ] **Step 6: Commit**

```bash
git add src/site.ts
git commit -m "feat: expand skills list to full resume parity (19 -> 29 tags)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

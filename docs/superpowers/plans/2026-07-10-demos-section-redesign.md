# Home Page Live Demos Section Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the home page's two remaining live demos (Ask my Finance AI Agent, Document → structured data) equal visual prominence in the "Live Demos" section, replacing the current lopsided layout (a wide feature card next to a stretched, content-sparse mini card).

**Architecture:** `DemosSection.astro`'s grid becomes two equal columns; Demo 02's card is rebuilt inline using Demo 01's exact class structure (`card feature reveal`, `badge`, `term`/`bar`/`body`, `run`) so both cards are styled by the same CSS rules, with a new mini preview widget (document icon + 3 extracted-field rows with confidence dots) giving Demo 02 real visual content instead of plain text. `DemoCard.astro` is deleted since its one remaining usage is replaced by this inline markup.

**Tech Stack:** Astro 5, `astro-icon` + `@iconify-json/lucide` (already installed, `file-text` icon already verified to exist earlier this session).

## Global Constraints

- Only `src/components/DemosSection.astro` (modified) and `src/components/DemoCard.astro` (deleted) change.
- No changes to `/demos/ask-my-agent` or `/demos/idp` pages, or the section's intro copy (eyebrow/heading/paragraph).
- Demo 02's preview content (exact values, do not paraphrase):
  - Terminal label: `delivery-order.jpg → extract`
  - Vendor: `Acme Trading` — high confidence (teal dot)
  - Total: `RM 1,240.00` — high confidence (teal dot)
  - Date: `18 Feb 2026` — medium confidence (amber dot)
- Confidence dot colors must match the real IDP demo's existing scheme: `--teal` for high, `--amber` for medium (verified against `src/components/IdpResultPanel.astro`'s `.conf-high`/`.conf-medium` rules from earlier work — not a new color choice).
- `DemoCard.astro` must have zero remaining references anywhere in `src/` before being deleted (verify with grep, not assumption).

---

### Task 1: Rebuild the Live Demos section as two equal cards

**Files:**
- Modify: `src/components/DemosSection.astro` (full rewrite)
- Delete: `src/components/DemoCard.astro`

**Interfaces:**
- Consumes: nothing from other tasks — this is the only task.
- Produces: nothing consumed elsewhere — this is the only task.

- [ ] **Step 1: Replace the entire content of `src/components/DemosSection.astro`**

```astro
---
import { Icon } from 'astro-icon/components';
---
<section id="demos">
  <div class="wrap">
    <div class="head reveal">
      <span class="eyebrow">// live · real inference · zero setup</span>
      <h2>Don't read about my AI work — <span class="grad">use it.</span></h2>
      <p>Each demo mirrors a system I've shipped in production. No sign-up, no API key. Rate-limited and abuse-guarded so it stays free.</p>
    </div>
    <div class="grid">
      <a class="card feature reveal" href="/demos/ask-my-agent">
        <span class="badge">● Demo 01 — Agentic RAG</span>
        <h3>Ask my Finance AI Agent</h3>
        <p class="muted">Grounded in my real projects &amp; experience.</p>
        <div class="term">
          <div class="bar"><i style="background:var(--coral)"></i><i style="background:var(--amber)"></i><i style="background:var(--teal)"></i><span class="mono t">finance-agent · llm · rag</span></div>
          <div class="body">
            <div class="msg u">What's your most impactful automation?</div>
            <div class="msg a">At CR Digital I built an <b>IDP pipeline (LLM + OCR)</b> that hit <span class="mono">95%</span> extraction accuracy on complex PDFs, and backend automation that lifted ops efficiency <span class="mono">90%</span>. Want the architecture?</div>
          </div>
        </div>
        <span class="run mono">▶ open the live demo →</span>
      </a>
      <a class="card feature reveal" href="/demos/idp">
        <span class="badge">● Demo 02 — IDP</span>
        <h3>Document → structured data</h3>
        <p class="muted">Paste an invoice / delivery order — watch it extract clean JSON.</p>
        <div class="term">
          <div class="bar"><i style="background:var(--amber)"></i><i style="background:var(--teal)"></i><i style="background:var(--indigo)"></i><span class="mono t">delivery-order.jpg → extract</span></div>
          <div class="body idp-body">
            <div class="doc-icon" aria-hidden="true"><Icon name="lucide:file-text" width={20} height={20} /></div>
            <div class="fields">
              <div class="field"><span class="fl">Vendor</span><span class="fv">Acme Trading</span><i class="dot high"></i></div>
              <div class="field"><span class="fl">Total</span><span class="fv">RM 1,240.00</span><i class="dot high"></i></div>
              <div class="field"><span class="fl">Date</span><span class="fv">18 Feb 2026</span><i class="dot med"></i></div>
            </div>
          </div>
        </div>
        <span class="run mono">▶ open demo →</span>
      </a>
    </div>
  </div>
</section>
<style>
  section{padding:84px 0;position:relative;z-index:1}
  .head{margin-bottom:42px}
  .head h2{font-size:clamp(1.9rem,4vw,2.7rem);font-weight:600;margin:12px 0 10px}
  .head p{color:var(--muted);max-width:58ch}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
  @media(max-width:820px){.grid{grid-template-columns:1fr}}
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:24px;box-shadow:0 8px 24px rgba(60,45,30,.05);display:block;transition:transform .25s,border-color .25s}
  .card:hover{transform:translateY(-4px);border-color:color-mix(in srgb, var(--coral) 50%, transparent)}
  .feature h3{font-size:21px;font-weight:600;margin-top:14px}
  .muted{color:var(--muted);font-size:14px}
  .badge{display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--coral-text);border:1px solid color-mix(in srgb, var(--coral) 28%, transparent);background:color-mix(in srgb, var(--coral) 7%, transparent);padding:5px 11px;border-radius:100px}
  .term{margin-top:16px;background:var(--bg2);border:1px solid var(--border);border-radius:13px;overflow:hidden}
  .bar{display:flex;align-items:center;gap:6px;padding:9px 12px;border-bottom:1px solid var(--border);background:color-mix(in srgb, var(--ink) 5%, var(--bg2))}
  .bar i{width:10px;height:10px;border-radius:50%}
  .bar .t{margin-left:8px;font-size:11px;color:var(--muted)}
  .body{padding:14px;font-size:14px}
  .msg{padding:10px 13px;border-radius:11px;margin-bottom:9px;max-width:92%}
  .msg.u{background:color-mix(in srgb, var(--indigo) 10%, transparent);border:1px solid color-mix(in srgb, var(--indigo) 25%, transparent);margin-left:auto}
  .msg.a{background:var(--card);border:1px solid var(--border)}
  .msg.a .mono{color:var(--coral-text)}
  .run{display:inline-block;color:var(--coral-text);font-size:12px;margin-top:14px}
  .idp-body{display:flex;gap:14px;align-items:center}
  .doc-icon{width:40px;height:40px;border-radius:10px;background:color-mix(in srgb, var(--amber) 15%, transparent);color:var(--amber-text);display:flex;align-items:center;justify-content:center;flex:0 0 auto}
  .fields{flex:1;display:flex;flex-direction:column;gap:6px;min-width:0}
  .field{display:flex;align-items:center;gap:8px}
  .field .fl{color:var(--muted);font-size:11px;flex:0 0 42px}
  .field .fv{flex:1;font-family:var(--font-mono);font-weight:600;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .field .dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto}
  .field .dot.high{background:var(--teal)}
  .field .dot.med{background:var(--amber)}
</style>
```

Key changes from the previous version:
- `import DemoCard from './DemoCard.astro';` is removed (no longer used); `import { Icon } from 'astro-icon/components';` is added instead (used by Demo 02's new document icon).
- `.grid` changes from `grid-template-columns:1.5fr 1fr` to `grid-template-columns:1fr 1fr`.
- The `<div class="minis">` wrapper and its two CSS rules (`.minis{...}`, `.minis :global(.card){...}`) are removed — both cards are now direct children of `.grid`, matching Demo 01's existing structure, so no stretch-fix is needed.
- Demo 02 is now a full `<a class="card feature reveal">` (previously a `<DemoCard>` component instance), reusing every class Demo 01 uses (`card`, `feature`, `reveal`, `badge`, `term`, `bar`, `body`, `run`) so both cards are governed by the same CSS rules — true parity, not visually-similar duplicate CSS.
- New CSS: `.idp-body`, `.doc-icon`, `.fields`, `.field`, `.field .fl`/`.fv`/`.dot` — styles Demo 02's new preview (icon badge + 3 label/value/confidence-dot rows). This is additive; nothing existing is removed except the `.minis` rules noted above.

- [ ] **Step 2: Delete `src/components/DemoCard.astro`**

```bash
rm "src/components/DemoCard.astro"
```

- [ ] **Step 3: Confirm no remaining references to `DemoCard`**

Run: `grep -rn "DemoCard" src/`
Expected: no output (zero matches) — confirms the deletion didn't break any other file.

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: build succeeds, 9 pages generated. (If the build fails complaining about a missing `DemoCard` import, Step 3's grep should have already caught it — re-check you didn't miss a reference.)

- [ ] **Step 5: Run the full unit test suite (regression check)**

Run: `npm test`
Expected: all existing tests still pass (105 at time of writing) — this change touches no server-side logic.

- [ ] **Step 6: Visual sanity check**

Start a local preview, view the home page's "Live Demos" section, and confirm at 1280px, 820px, and 375px:
- Both cards are equal width and read as equally substantial (no leftover empty space or size imbalance).
- Demo 02's card shows the document icon, and all 3 field rows (Vendor/Total/Date) with their sample values and correctly-colored confidence dots (teal for the first two, amber for Date).
- Demo 01's card is visually unchanged apart from being narrower.
- No horizontal scroll at 375px; the grid collapses to a single column below 820px as before.

- [ ] **Step 7: Commit**

```bash
git add src/components/DemosSection.astro
git rm src/components/DemoCard.astro
git commit -m "feat: redesign Live Demos section with two equal, equally-rich demo cards

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

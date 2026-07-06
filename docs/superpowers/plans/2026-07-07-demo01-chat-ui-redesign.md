# Demo 01 Chat UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current unfinished-looking chat widget on `/demos/ask-my-agent` with a polished "Product Card" panel (avatar header, message bubbles with citation chips, empty-state suggested prompts, collapsible tech-stack section) and fix the Turnstile widget so it no longer renders as a loud box overlapping the form.

**Architecture:** Pure frontend change — new markup/CSS in `src/pages/demos/[slug].astro` (scoped to the `ask-my-agent` branch only) plus a restructured DOM-rendering layer in `src/scripts/agent-chat.ts`. The backend contract (`POST /api/agent`, SSE wire format) is completely unchanged; only how the client renders it changes.

**Tech Stack:** Astro, vanilla TypeScript (no framework, matching the existing `enhance.ts`/`agent-chat.ts` pattern), Playwright for e2e verification.

## Global Constraints

- **No backend changes.** `functions/api/agent.ts`, `functions/api/admin/seed-corpus.ts`, everything under `src/server/` stay untouched. The SSE wire format (`data: {"delta":"..."}\n\n`, final `data: {"done":true,"citations":[...]}\n\n`) is consumed as-is.
- **No changes to Demo 02/03** (`idp`, `automation-blueprint`) — their "Under the hood" section must render pixel-identical to today (verify via build output).
- **Design tokens only** — reuse existing `--coral`/`--amber`/`--indigo`/`--violet`/`--teal` (and their `-text` variants) plus `--bg`/`--bg2`/`--card`/`--ink`/`--muted`/`--border`/`--font-head`/`--font-mono` from `src/styles/tokens.css`. No new colors.
- **Preserve existing e2e test selectors where possible**: `.chat-msg.user`/`.chat-msg.assistant` must contain ONLY the message text (no avatar/icon inside them) so existing `toHaveText()` assertions keep working; `#chat-form button[type="submit"]` must remain a valid selector for the send button.
- **Turnstile:** switch to `data-appearance="interaction-only"` (Cloudflare's standard mode for background verification with no visible box in the common case) and wire `data-callback="onTurnstileVerified"` to reveal a small "Verified" badge — this is a config/behavior fix, not new Turnstile functionality.

---

## File Structure

```
src/pages/demos/[slug].astro   # Task 1 — new chat card markup (ask-my-agent branch only) + collapsible "Under the hood" (ask-my-agent only) + new <style> rules
src/scripts/agent-chat.ts       # Task 2 — restructured DOM rendering (avatar rows, empty-state, chip auto-submit, collapsible toggle, Turnstile callback); SSE fetch/parsing logic unchanged
tests/e2e/agent-chat.spec.ts    # Task 3 — 1 new test (chip auto-submit); 2 existing tests verified still passing unchanged
```

---

## Task 1: Redesign the demo page markup and styles

**Files:**
- Modify: `src/pages/demos/[slug].astro`

**Interfaces:**
- Produces: the DOM structure Task 2's `agent-chat.ts` depends on — specifically the element IDs `chat-widget`, `chat-messages`, `chat-empty`, `chat-form`, `chat-input`, `verify-badge`, `how-toggle`, `how-stack`, and the `.chip[data-prompt="..."]` buttons inside `#chat-empty`.
- Consumes: nothing new (same `demo` props object already in scope).

**Context:** This is presentational — not a strict TDD task (there's no meaningful unit to red-green on Astro markup). The verification gate is a successful build plus confirming the new markup is correctly scoped to only the `ask-my-agent` page. This mirrors how prior UI-assembly tasks in this project were verified (build + targeted grep, not unit tests).

- [ ] **Step 1: Read the current file to confirm nothing else has changed underneath you**

The file should currently match this shape (read `src/pages/demos/[slug].astro` yourself and confirm before editing — if it differs from what's described here, stop and report rather than guessing):
- Frontmatter defines a `demos` object with `ask-my-agent`/`idp`/`automation-blueprint` entries and a `getStaticPaths` mapping them.
- Template has: back link, tag, `<h1>`, blurb, status div, a `{slug === 'ask-my-agent' && (...)}` block containing the current `#chat-widget` div, then an unconditional `<h2>Under the hood</h2><ul class="stack">...</ul>`, then `<Footer />`.
- A `<style>` block with `.article`/`.back`/`.tag`/`.h1`/`.blurb`/`.status`/`.stack`/`.chat-widget`/`.chat-messages`/`.chat-msg`/`.chat-citations`/`.chat-status`/`.chat-form` rules.
- Two conditional `<script>` tags after the style block (Turnstile's `api.js` + the `agent-chat.ts` import), gated on `slug === 'ask-my-agent'`.

- [ ] **Step 2: Replace the `ask-my-agent` chat widget block**

Replace this exact block:
```astro
    {slug === 'ask-my-agent' && (
      <div id="chat-widget" class="chat-widget">
        <div id="chat-messages" class="chat-messages" aria-live="polite"></div>
        <div id="chat-status" class="chat-status mono"></div>
        <form id="chat-form" class="chat-form">
          <input id="chat-input" type="text" placeholder="Ask about my experience or projects…" autocomplete="off" required />
          <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA"></div>
          <button type="submit" class="btn btn-primary">Send</button>
        </form>
      </div>
    )}
```

with:
```astro
    {slug === 'ask-my-agent' && (
      <div id="chat-widget" class="chatcard">
        <div class="chatcard-head">
          <div class="avatar" aria-hidden="true">LY</div>
          <div class="head-meta">
            <div class="head-name">Finance AI Agent</div>
            <div class="head-sub"><span class="dot"></span> Online · Cloudflare Workers AI</div>
          </div>
          <span class="head-badge mono">● live</span>
        </div>
        <div id="chat-messages" class="chat-messages" aria-live="polite">
          <div id="chat-empty" class="chat-empty">
            <div class="empty-icon" aria-hidden="true">💬</div>
            <div class="empty-title">Ask about a real project</div>
            <div class="empty-sub">Grounded answers, cited sources — try a prompt:</div>
            <div class="chips">
              <button type="button" class="chip mono" data-prompt="What's your biggest impact?">Biggest impact?</button>
              <button type="button" class="chip mono" data-prompt="List your technical skills">List your skills</button>
              <button type="button" class="chip mono" data-prompt="What accuracy did your IDP pipeline reach?">IDP accuracy?</button>
            </div>
          </div>
        </div>
        <form id="chat-form" class="chat-form">
          <input id="chat-input" type="text" placeholder="Ask about my experience or projects…" autocomplete="off" required />
          <div class="cf-turnstile" data-sitekey="1x00000000000000000000AA" data-appearance="interaction-only" data-callback="onTurnstileVerified"></div>
          <span id="verify-badge" class="verify-badge mono" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><path d="M20 6L9 17l-5-5"></path></svg>
            Verified
          </span>
          <button type="submit" class="send" aria-label="Send message">→</button>
        </form>
      </div>
    )}
```

- [ ] **Step 3: Replace the unconditional "Under the hood" block with a slug-conditional version**

Replace this exact block:
```astro
    <h2>Under the hood</h2>
    <ul class="stack">{demo.stack.map((s) => <li class="mono">{s}</li>)}</ul>
```

with:
```astro
    {slug === 'ask-my-agent' ? (
      <>
        <div class="how-head">
          <h2>Under the hood</h2>
          <button type="button" id="how-toggle" class="how-toggle mono">▾ show details</button>
        </div>
        <ul id="how-stack" class="stack" hidden>{demo.stack.map((s) => <li class="mono">{s}</li>)}</ul>
      </>
    ) : (
      <>
        <h2>Under the hood</h2>
        <ul class="stack">{demo.stack.map((s) => <li class="mono">{s}</li>)}</ul>
      </>
    )}
```

- [ ] **Step 4: Replace the chat-related `<style>` rules**

Remove these existing rules (they're being replaced):
```css
  .chat-widget{margin:24px 0 32px;border:1px solid var(--border);border-radius:16px;background:var(--card);padding:16px;box-shadow:0 8px 24px rgba(60,45,30,.05)}
  .chat-messages{max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;margin-bottom:10px}
  .chat-msg{padding:10px 13px;border-radius:11px;max-width:88%;font-size:14.5px;white-space:pre-wrap}
  .chat-msg.user{background:color-mix(in srgb, var(--indigo) 10%, transparent);border:1px solid color-mix(in srgb, var(--indigo) 25%, transparent);align-self:flex-end}
  .chat-msg.assistant{background:#fff;border:1px solid var(--border);align-self:flex-start}
  .chat-citations{font-size:11.5px;color:var(--coral-text);margin:-4px 0 4px 4px}
  .chat-status{min-height:18px;font-size:12.5px;color:var(--muted);margin-bottom:6px}
  .chat-form{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .chat-form input{flex:1;min-width:180px;border:1px solid var(--border);border-radius:11px;padding:11px 14px;font-family:inherit;font-size:14px;background:#fff}
  .chat-form input:focus{outline:2px solid var(--indigo);outline-offset:0}
```

Add these rules in their place (append at the end of the existing `<style>` block, before the closing `</style>` tag):
```css
  .chatcard{border:1px solid var(--border);border-radius:20px;background:var(--card);box-shadow:0 10px 30px rgba(60,45,30,.08);overflow:hidden;margin:24px 0 32px}
  .chatcard-head{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid var(--border);background:linear-gradient(180deg,#fff,var(--card))}
  .avatar{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,var(--coral),var(--amber));display:flex;align-items:center;justify-content:center;color:#fff;font-family:var(--font-head);font-weight:700;font-size:14px;flex:0 0 auto}
  .head-meta{flex:1}
  .head-name{font-weight:600;font-size:14px}
  .head-sub{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--muted)}
  .head-sub .dot{width:6px;height:6px;border-radius:50%;background:#16a34a;box-shadow:0 0 0 0 rgba(22,163,74,.5);animation:chatpulse 2s infinite}
  @keyframes chatpulse{70%{box-shadow:0 0 0 6px rgba(22,163,74,0)}}
  .head-badge{font-size:10.5px;color:var(--indigo);border:1px solid color-mix(in srgb, var(--indigo) 30%, transparent);background:color-mix(in srgb, var(--indigo) 8%, transparent);padding:4px 9px;border-radius:100px}

  .chat-messages{max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:18px;background:var(--bg2)}
  .chat-empty{margin:auto;text-align:center;padding:10px 12px 4px;max-width:320px}
  .empty-icon{font-size:24px;margin-bottom:8px}
  .empty-title{font-weight:600;font-size:14px;margin-bottom:4px}
  .empty-sub{color:var(--muted);font-size:12.5px;margin-bottom:16px}
  .chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
  .chip{background:var(--card);border:1px solid var(--border);padding:7px 12px;border-radius:100px;cursor:pointer;transition:.15s;color:var(--ink);font-size:11.5px}
  .chip:hover{border-color:var(--coral);color:var(--coral-text)}

  .msg-row{display:flex;gap:9px;max-width:88%}
  .msg-row.user{align-self:flex-end;flex-direction:row-reverse}
  .msg-row.assistant{align-self:flex-start}
  .msg-avatar{width:24px;height:24px;border-radius:7px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-family:var(--font-head);font-weight:700;color:#fff}
  .msg-avatar.assistant{background:linear-gradient(135deg,var(--coral),var(--amber))}
  .msg-avatar.user{background:var(--indigo)}
  .chat-msg{padding:10px 13px;border-radius:13px;font-size:13.5px;line-height:1.5;white-space:pre-wrap}
  .chat-msg.assistant{background:var(--card);border:1px solid var(--border);border-radius:13px 13px 13px 3px}
  .chat-msg.user{background:linear-gradient(135deg,var(--indigo),color-mix(in srgb, var(--indigo) 70%, var(--violet)));color:#fff;border-radius:13px 13px 3px 13px}
  .typing-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--muted);margin:0 1.5px;animation:chatblink 1.2s infinite}
  .typing-dot:nth-child(2){animation-delay:.2s}
  .typing-dot:nth-child(3){animation-delay:.4s}
  @keyframes chatblink{0%,60%,100%{opacity:.25}30%{opacity:1}}
  .chat-citations{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0 0 33px}
  .chat-citations .cite{font-size:10px;color:var(--teal-text);background:color-mix(in srgb, var(--teal) 8%, transparent);border:1px solid color-mix(in srgb, var(--teal) 25%, transparent);padding:3px 7px;border-radius:100px}

  .chat-form{display:flex;gap:8px;align-items:center;padding:14px 16px;border-top:1px solid var(--border);background:var(--card)}
  .chat-form input{flex:1;border:1px solid var(--border);border-radius:11px;padding:11px 14px;font-family:inherit;font-size:13.5px;background:#fff}
  .chat-form input:focus{outline:2px solid var(--indigo);outline-offset:0}
  .verify-badge{display:flex;align-items:center;gap:5px;font-size:10px;color:var(--teal-text);white-space:nowrap}
  .send{width:40px;height:40px;border-radius:11px;border:none;background:linear-gradient(135deg,var(--coral),var(--amber));color:#fff;font-size:16px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto}
  .send:focus-visible{outline:2px solid var(--indigo);outline-offset:2px}

  .how-head{display:flex;align-items:center;justify-content:space-between;margin-top:28px}
  .how-head h2{font-size:15px;margin:0}
  .how-toggle{font-size:11px;color:var(--muted);background:none;border:none;cursor:pointer;padding:4px}
```

- [ ] **Step 5: Build and verify scoping**

Run:
```bash
npm run build
```
Expected: PASS, 9 pages built.

Then confirm the new markup exists ONLY on `ask-my-agent` and the other two demo pages are byte-identical to before for their "Under the hood" section:
```bash
grep -c 'class="chatcard"' dist/demos/ask-my-agent/index.html
grep -c 'class="chatcard"' dist/demos/idp/index.html
grep -c 'class="chatcard"' dist/demos/automation-blueprint/index.html
grep -c 'id="how-toggle"' dist/demos/idp/index.html
grep -c 'id="how-toggle"' dist/demos/automation-blueprint/index.html
```
Expected: first grep returns `1`; the other four return `0` (no match, grep exits 1 — that's expected here, not a failure).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: redesign Demo 01 chat panel markup and styles"
```

---

## Task 2: Restructure `agent-chat.ts`'s DOM rendering

**Files:**
- Modify: `src/scripts/agent-chat.ts`

**Interfaces:**
- Consumes: the DOM structure from Task 1 (`#chat-empty`, `#verify-badge`, `#how-toggle`, `#how-stack`, `.chip[data-prompt]`).
- Produces: no new exports — this is the page's client script, invoked via its module side-effects (identical to how it's imported today: `<script>import '../../scripts/agent-chat.ts';</script>`).

**Context:** The `sendMessage` function's fetch call and SSE-parsing loop are **unchanged in substance** — only how results are written into the DOM changes (avatar rows instead of bare bubbles, citation chips instead of one text line, a typing-dot placeholder instead of a separate status line, empty-state hiding, chip-click auto-submit, and the Turnstile success callback). This matches the DOM-glue nature of the file — verified via build/typecheck + the e2e suite in Task 3, not unit tests, consistent with how this file was tested when first created.

- [ ] **Step 1: Read the current file to confirm the starting point**

Read `src/scripts/agent-chat.ts`. It should currently export nothing, define `ChatMessage`, `state`, `el()`, `appendMessage()`, `setStatus()`, `sendMessage()`, and a `document !== 'undefined'` guarded block wiring the form's submit handler. If it differs, stop and report rather than guessing.

- [ ] **Step 2: Replace the entire file content**

Replace the full contents of `src/scripts/agent-chat.ts` with:
```ts
interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const state = { history: [] as ChatMessage[] };

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

function hideEmptyState() {
  const empty = document.getElementById('chat-empty');
  if (empty) empty.hidden = true;
}

function appendMessage(role: 'user' | 'assistant', text: string): HTMLElement {
  hideEmptyState();
  const list = el<HTMLDivElement>('chat-messages');

  const row = document.createElement('div');
  row.className = `msg-row ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `msg-avatar ${role}`;
  avatar.textContent = role === 'user' ? 'Y' : 'LY';
  avatar.setAttribute('aria-hidden', 'true');

  const bubble = document.createElement('div');
  bubble.className = `chat-msg ${role}`;
  if (text) {
    bubble.textContent = text;
  } else {
    bubble.innerHTML =
      '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
  }

  row.appendChild(avatar);
  row.appendChild(bubble);
  list.appendChild(row);
  list.scrollTop = list.scrollHeight;
  return bubble;
}

async function sendMessage(message: string, turnstileToken: string) {
  appendMessage('user', message);
  const assistantBubble = appendMessage('assistant', '');

  const res = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: state.history, turnstileToken }),
  });

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    assistantBubble.textContent = (err as { error?: string }).error ?? 'Something went wrong. Please try again.';
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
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
        const parsed = JSON.parse(payload);
        if (typeof parsed.delta === 'string') {
          full += parsed.delta;
          assistantBubble.textContent = full;
          el<HTMLDivElement>('chat-messages').scrollTop = el<HTMLDivElement>('chat-messages').scrollHeight;
        }
        if (parsed.done && Array.isArray(parsed.citations) && parsed.citations.length > 0) {
          const citeContainer = document.createElement('div');
          citeContainer.className = 'chat-citations';
          for (const source of parsed.citations as string[]) {
            const chip = document.createElement('span');
            chip.className = 'cite';
            chip.textContent = source;
            citeContainer.appendChild(chip);
          }
          assistantBubble.parentElement?.after(citeContainer);
        }
      } catch {
        // Ignore a malformed frame rather than breaking the whole stream render.
      }
    }
  }

  state.history.push({ role: 'user', content: message });
  state.history.push({ role: 'assistant', content: full });
}

function submitMessage() {
  const input = el<HTMLInputElement>('chat-input');
  const message = input.value.trim();
  if (!message) return;
  input.value = '';
  const tokenInput = document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
  void sendMessage(message, tokenInput?.value ?? '');
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('chat-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitMessage();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.chip[data-prompt]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const input = el<HTMLInputElement>('chat-input');
      input.value = chip.dataset.prompt ?? '';
      submitMessage();
    });
  });

  const howToggle = document.getElementById('how-toggle');
  const howStack = document.getElementById('how-stack');
  if (howToggle && howStack) {
    howToggle.addEventListener('click', () => {
      const isHidden = howStack.hasAttribute('hidden');
      if (isHidden) {
        howStack.removeAttribute('hidden');
        howToggle.textContent = '▴ hide details';
      } else {
        howStack.setAttribute('hidden', '');
        howToggle.textContent = '▾ show details';
      }
    });
  }

  (window as unknown as { onTurnstileVerified?: () => void }).onTurnstileVerified = () => {
    const badge = document.getElementById('verify-badge');
    if (badge) badge.hidden = false;
  };
}
```

- [ ] **Step 3: Build and typecheck**

Run:
```bash
npm run build
npm run check
```
Expected: both PASS, 0 type errors.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: restructure agent-chat.ts rendering for avatars, citations, empty state, and Turnstile callback"
```

---

## Task 3: Update and extend the e2e test suite

**Files:**
- Modify: `tests/e2e/agent-chat.spec.ts`

**Interfaces:**
- Consumes: `.chat-msg.user`/`.chat-msg.assistant` (text-only, unchanged contract), `.chat-citations` (now a container of `.cite` chips, but `toContainText` still matches a substring), `#chat-form button[type="submit"]` (still valid — the button kept `type="submit"`), the new `.chip[data-prompt="..."]` buttons and `#chat-empty`.

**Context:** The two existing tests should NOT need selector changes (verify this directly rather than assuming — Step 1 below is a real verification, not a formality, since Task 1/2's restructuring could have unintentionally broken something). One new test is added for the chip-driven auto-submit flow this redesign introduces.

- [ ] **Step 1: Run the existing suite first to confirm it's unaffected by Tasks 1-2**

Run:
```bash
npm run test:e2e -- agent-chat.spec.ts
```
Expected: PASS (2/2) — the two pre-existing tests ("sends a message and renders the streamed assistant reply with citations", "shows the server error message when the API returns a 4xx") continue to pass unchanged, because `.chat-msg.assistant`'s text content and the submit-button selector are both preserved by design.

If either fails, do not "fix" the test to match broken behavior — go back and check Task 1/2's markup against this plan's exact code before proceeding.

- [ ] **Step 2: Write the new test**

Add this test to `tests/e2e/agent-chat.spec.ts` (append after the existing two `test(...)` blocks, before the final closing of the file):
```ts
test('clicking a suggested prompt chip auto-fills and submits without a separate send action', async ({ page }) => {
  await page.route('**/api/agent', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"delta":"Sure — here you go."}\n\ndata: {"done":true,"citations":[]}\n\ndata: [DONE]\n\n',
    })
  );

  await page.goto('/demos/ask-my-agent');
  await expect(page.locator('#chat-empty')).toBeVisible();

  await page.click('.chip[data-prompt="List your technical skills"]');

  await expect(page.locator('#chat-empty')).toBeHidden();
  await expect(page.locator('.chat-msg.user').last()).toHaveText('List your technical skills');
  await expect(page.locator('.chat-msg.assistant').last()).toHaveText('Sure — here you go.');
});
```

- [ ] **Step 3: Run the new test**

Run:
```bash
npm run test:e2e -- agent-chat.spec.ts
```
Expected: PASS (3/3) — the two pre-existing tests plus this new one.

- [ ] **Step 4: Run the full e2e suite to confirm zero regressions elsewhere**

Run:
```bash
npm run test:e2e
```
Expected: PASS (8/8 — 5 from the site's original test suite + 3 in `agent-chat.spec.ts`).

- [ ] **Step 5: Run the full unit suite too, for completeness**

Run:
```bash
npm test
```
Expected: PASS (68/68 — unaffected, since no `src/server/**` files changed).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "test: add chip auto-submit e2e coverage for the redesigned chat panel"
```

---

## Task 4: Deploy and verify against the live site

**Files:** none (deploy + manual verification only).

**Context:** This branch should be based on `master` (the already-deployed, working production site) and merged back the same way Phase 1 and the Demo 01 backend were: build → deploy → verify against the real URL. No new Cloudflare resources are needed — this only touches static assets and client JS.

- [ ] **Step 1: Full local verification gate**

Run:
```bash
npm run check
npm test
npm run build
npm run test:e2e
```
Expected: all PASS (same counts as Tasks 2-3's steps).

- [ ] **Step 2: Deploy**

```bash
npx wrangler pages deploy dist --project-name lee-young --branch master
```
Expected: deploy succeeds; note the returned URL.

- [ ] **Step 3: Manual live verification**

- [ ] Load `https://lee-young.pages.dev/demos/ask-my-agent` in a real browser.
- [ ] Confirm the Turnstile widget does NOT appear as a visible box (interaction-only mode) — page should look clean with no dark rectangle in the composer row.
- [ ] Confirm the empty-state (icon, "Ask about a real project", 3 prompt chips) is visible before sending anything.
- [ ] Click a suggested-prompt chip — confirm it immediately sends (no separate click needed) and the empty state disappears.
- [ ] Ask a manual question — confirm the typing-dot indicator appears briefly, then streams in real text, and a citation chip row appears under the answer.
- [ ] Click "▾ show details" under "Under the hood" — confirm the tech-stack chips expand, and the label flips to "▴ hide details".
- [ ] Load `https://lee-young.pages.dev/demos/idp` and `https://lee-young.pages.dev/demos/automation-blueprint` — confirm both look exactly as they did before this change (flat, always-visible "Under the hood" list, no toggle, no chat widget).

- [ ] **Step 4: Commit (if Step 3 surfaced any fix)**

Only if manual verification in Step 3 required a fix:
```bash
git add -A
git commit -m "fix: <describe the specific issue found during live verification>"
```
If no fix was needed, there is nothing to commit for this task.

---

## Self-Review

**1. Spec coverage** (against `docs/superpowers/specs/2026-07-07-demo01-chat-ui-redesign.md`):
- §3.1-3.3 (card container, header, message thread incl. avatars/bubbles/citations/typing indicator/empty state with auto-submit chips) → Tasks 1, 2. ✓
- §3.4 (composer + Verified badge) → Tasks 1, 2. ✓
- §3.5 (collapsible "Under the hood", collapsed by default, scoped to `ask-my-agent` only) → Task 1 Step 3, verified not to affect other demos in Step 5. ✓
- §4 (Turnstile `interaction-only` + `data-callback`) → Task 1 Step 2 (markup), Task 2 (callback wiring). ✓
- §5 (SSE/networking logic unchanged, only DOM-construction changes) → Task 2's `sendMessage` keeps the identical fetch/stream-reading/parsing structure from the current file; only citation/bubble-construction code differs. ✓
- §6 (test updates + new chip-auto-submit case + manual live verification) → Tasks 3, 4. ✓
- §7 (no backend changes, no other demo page changes) → Global Constraints + Task 1 Step 5's explicit grep verification. ✓

**2. Placeholder scan:** No "TBD"/"add appropriate handling" phrasing. Every step has complete, copy-pasteable code. Task 4's Step 4 conditional commit message is a real, standard pattern (only commit if a fix was needed), not a vague placeholder.

**3. Type consistency:** Verified `role: 'user' | 'assistant'` used identically in `ChatMessage`, `appendMessage()`'s parameter, and the CSS class names (`msg-row ${role}`, `msg-avatar ${role}`, `chat-msg ${role}`) across Tasks 1-2. Element IDs referenced in Task 2 (`chat-empty`, `verify-badge`, `how-toggle`, `how-stack`, `chat-messages`, `chat-input`, `chat-form`) all match exactly what Task 1 creates — traced each one. The `.chip[data-prompt]` selector and `dataset.prompt` property name match between Task 1's markup (`data-prompt="..."`) and Task 2's `chip.dataset.prompt` access. Task 3's new test's chip selector (`'.chip[data-prompt="List your technical skills"]'`) matches the exact `data-prompt` value Task 1 assigns to that specific chip.

No issues found.

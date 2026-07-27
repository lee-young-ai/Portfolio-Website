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

function showLimitReached(message?: string) {
  const messages = document.getElementById('chat-messages');
  const form = document.getElementById('chat-form');
  const takeover = document.getElementById('chat-limit-reached');
  if (messages) messages.hidden = true;
  if (form) form.hidden = true;
  if (takeover) {
    // The actual try-count is configured server-side (CHAT_LIFETIME_LIMIT)
    // and can change without a code deploy, so prefer the server's message
    // text over the static copy baked into this component at build time.
    if (message) {
      const sub = takeover.querySelector('.limit-sub');
      if (sub) sub.textContent = message;
    }
    takeover.hidden = false;
  }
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
    const errObj = err as { error?: string; limitReached?: boolean };
    if (errObj.limitReached) {
      showLimitReached(errObj.error);
      return;
    }
    assistantBubble.textContent = errObj.error ?? 'Something went wrong. Please try again.';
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
  // Turnstile tokens are single-use — Cloudflare rejects a reused token with
  // "Verification failed" on the very next message. Reset right after reading
  // it so the widget silently re-solves in the background, ready before the
  // visitor sends their next message.
  (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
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
        howToggle.setAttribute('aria-expanded', 'true');
      } else {
        howStack.setAttribute('hidden', '');
        howToggle.textContent = '▾ show details';
        howToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  (window as unknown as { onTurnstileVerified?: () => void }).onTurnstileVerified = () => {
    const badge = document.getElementById('verify-badge');
    if (badge) badge.hidden = false;
  };
}

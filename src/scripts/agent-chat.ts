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

function appendMessage(role: 'user' | 'assistant', text: string): HTMLElement {
  const list = el<HTMLDivElement>('chat-messages');
  const bubble = document.createElement('div');
  bubble.className = `chat-msg ${role}`;
  bubble.textContent = text;
  list.appendChild(bubble);
  list.scrollTop = list.scrollHeight;
  return bubble;
}

function setStatus(text: string) {
  el<HTMLDivElement>('chat-status').textContent = text;
}

async function sendMessage(message: string, turnstileToken: string) {
  appendMessage('user', message);
  const assistantBubble = appendMessage('assistant', '');
  setStatus('Thinking…');

  const res = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: state.history, turnstileToken }),
  });

  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: 'Something went wrong.' }));
    setStatus('');
    assistantBubble.textContent = (err as { error?: string }).error ?? 'Something went wrong. Please try again.';
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
  let buffer = '';
  setStatus('');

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
          const cite = document.createElement('div');
          cite.className = 'chat-citations mono';
          cite.textContent = `Sources: ${parsed.citations.join(', ')}`;
          assistantBubble.after(cite);
        }
      } catch {
        // Ignore a malformed frame rather than breaking the whole stream render.
      }
    }
  }

  state.history.push({ role: 'user', content: message });
  state.history.push({ role: 'assistant', content: full });
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('chat-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = el<HTMLInputElement>('chat-input');
      const message = input.value.trim();
      if (!message) return;
      input.value = '';
      const tokenInput = document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]');
      await sendMessage(message, tokenInput?.value ?? '');
    });
  }
}

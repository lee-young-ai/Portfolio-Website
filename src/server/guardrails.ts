const MAX_LENGTH = 500;

const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any )?(previous|prior|above) instructions/i,
  /disregard (the |all |any )?(above|previous|prior)/i,
  /you are now(?! (offering|providing|available|able to help|working|live|online|open for))/i,
  /new instructions?:/i,
  /reveal (your |the )?system prompt/i,
  /forget everything you (were told|know)/i,
];

export type GuardrailResult = { ok: true } | { ok: false; reason: string };

export function checkInput(message: string): GuardrailResult {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'Message cannot be empty.' };
  }
  if (trimmed.length > MAX_LENGTH) {
    return { ok: false, reason: `Message is too long (max ${MAX_LENGTH} characters).` };
  }
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { ok: false, reason: "I can only discuss Lee's skills, experience, and projects." };
    }
  }
  return { ok: true };
}

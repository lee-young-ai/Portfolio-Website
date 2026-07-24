interface SiteverifyResponse {
  success: boolean;
  'error-codes'?: string[];
}

export async function verifyTurnstile(token: string, secret: string, ip: string | null): Promise<boolean> {
  if (!token) return false;
  // A secret set via manual copy-paste (dashboard field, CLI stdin) can
  // silently pick up a trailing newline or space without the person
  // noticing — Cloudflare treats that as a completely different secret
  // string and rejects every request with invalid-input-secret. Trimming
  // is always safe: a correctly-entered secret never legitimately has
  // leading/trailing whitespace.
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret: secret.trim(), response: token.trim(), remoteip: ip ?? undefined }),
  });
  const data = (await res.json()) as SiteverifyResponse;
  if (data.success !== true) {
    // Cloudflare's siteverify response includes *why* it failed (e.g.
    // "invalid-input-secret" means the secret itself is wrong;
    // "timeout-or-duplicate" means the token was reused/expired) — log it
    // rather than silently collapsing every failure reason into one 403.
    console.error('turnstile: siteverify rejected token', JSON.stringify(data['error-codes'] ?? []));
  }
  return data.success === true;
}

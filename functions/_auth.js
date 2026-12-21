// Verify a Firebase ID token (Google sign-in) in a Pages Function.
const PROJECT_ID = 'ticket-qr-generator';
let jwksCache = null;

async function getKeys() {
  if (!jwksCache) {
    const res = await fetch(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    jwksCache = (await res.json()).keys;
  }
  return jwksCache;
}

function b64urlToBytes(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function verifyStaff(context) {
  const header = context.request.headers.get('Authorization') || '';
  const token = header.replace('Bearer ', '');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) return null;
    if (payload.aud !== PROJECT_ID) return null;
    if (payload.iss !== 'https://securetoken.google.com/' + PROJECT_ID) return null;
    const jwk = (await getKeys()).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]),
      new TextEncoder().encode(parts[0] + '.' + parts[1])
    );
    if (!valid) return null;
    // Optional staff allowlist: set STAFF_EMAILS env var (comma separated)
    // in Cloudflare to restrict access to specific Google accounts.
    const allow = (context.env.STAFF_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean);
    if (allow.length && !allow.includes(payload.email)) return null;
    return payload;
  } catch {
    return null;
  }
}

import { createHmac, timingSafeEqual } from 'crypto';

export const SESSION_COOKIE = 'session';
export const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function sign(payload: string, secret: string): Buffer {
  // The label keeps this key separate from any other use of the same secret.
  const key = createHmac('sha256', secret).update('prompt-library/session/v1').digest();
  return createHmac('sha256', key).update(payload).digest();
}

export function createSessionToken(userId: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: String(userId), exp: now + SESSION_MAX_AGE_MS })
  ).toString('base64url');
  return `${payload}.${sign(payload, secret).toString('base64url')}`;
}

/** Returns the user id, or null when the token is missing, altered or expired. */
export function verifySessionToken(token: unknown, secret: string, now = Date.now()): string | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, signature] = parts;
  const given = Buffer.from(signature, 'base64url');
  const expected = sign(payload, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof uid !== 'string' || typeof exp !== 'number' || now >= exp) return null;
    return uid;
  } catch {
    return null;
  }
}

/** Exact match only: a prefix match would accept look-alike domains. */
export function isAdminEmail(email: string, adminEmails: string[]): boolean {
  return adminEmails.includes(email.trim().toLowerCase());
}

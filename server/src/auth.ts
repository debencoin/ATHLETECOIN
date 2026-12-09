import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, saltHex, hashHex] = stored.split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const hash = scryptSync(pw, Buffer.from(saltHex, 'hex'), 32);
  const want = Buffer.from(hashHex, 'hex');
  return want.length === hash.length && timingSafeEqual(want, hash);
}

/** Minimal HS256 JWT. */
export function signToken(sub: string, secret: string, ttlSec = 60 * 60 * 24 * 30): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token: string, secret: string): string | null {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const want = createHmac('sha256', secret).update(`${h}.${p}`).digest();
  const got = Buffer.from(s, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (typeof sub !== 'string' || typeof exp !== 'number' || exp < Date.now() / 1000) return null;
    return sub;
  } catch {
    return null;
  }
}

/** Verify the HMAC the ISO bridge firmware puts on each set summary. */
export function verifyDeviceSignature(canonical: string, sigHex: string | undefined, secretHex: string | undefined): boolean {
  if (!sigHex || !secretHex || !/^[0-9a-f]{64}$/i.test(sigHex)) return false;
  const want = createHmac('sha256', Buffer.from(secretHex, 'hex')).update(canonical).digest();
  const got = Buffer.from(sigHex, 'hex');
  return got.length === want.length && timingSafeEqual(got, want);
}

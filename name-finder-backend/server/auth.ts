import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_KEYLEN = 64;
const SESSION_DEFAULT_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionClaims {
  sid: string;
  exp: number;
}

/**
 * Constant-time string comparison via SHA-256 digests so lengths are never leaked.
 */
export function constantTimeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Hashes a password with a fresh 16-byte random salt using Node's scrypt.
 * Format: scrypt:<saltHex>:<hashHex>
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, SCRYPT_KEYLEN)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `scrypt:<saltHex>:<hashHex>` hash
 * using constant-time comparison.
 */
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (!password || !storedHash) {
    return false;
  }

  const parts = storedHash.trim().split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || !/^[0-9a-f]+$/i.test(hashHex)) {
    return false;
  }

  const expected = Buffer.from(hashHex, 'hex');
  const derived = (await scryptAsync(password, saltHex, expected.length)) as Buffer;

  if (derived.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Creates a stateless HMAC-SHA256 signed session token containing a unique session ID.
 */
export function createSessionToken(
  secret: string,
  ttlSeconds: number = SESSION_DEFAULT_TTL_SECONDS,
  nowMs: number = Date.now(),
  sid: string = crypto.randomBytes(16).toString('hex'),
): string {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', sid, exp }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed session token and returns its claims if valid.
 */
export function parseVerifiedSessionToken(
  token: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
): SessionClaims | null {
  if (!token || !secret) {
    return null;
  }

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return null;
  }

  const payload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!payload || !providedSig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { role?: unknown; sid?: unknown; exp?: unknown };
    if (
      decoded.role !== 'admin' ||
      typeof decoded.sid !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (decoded.exp <= Math.floor(nowMs / 1000)) {
      return null;
    }
    return { sid: decoded.sid, exp: decoded.exp };
  } catch {
    return null;
  }
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  return parseVerifiedSessionToken(token, secret, nowMs) !== null;
}

/**
 * Parses a Cookie HTTP header into a key/value map.
 */
export function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const pair of header.split(';')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    const val = pair.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

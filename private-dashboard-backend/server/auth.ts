import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getSessionSecret } from './config.ts';
import {
  createSessionRecord,
  deleteSessionByTokenHash,
  findSessionByTokenHash,
  resolveRetinaMasterPassword,
  saveRetinaMasterPassword,
  touchSession,
} from './db.ts';
import { verifyMasterPasswordWithRetina } from './retinaClient.ts';

export const SESSION_COOKIE_NAME = 'retina_dash_sid';
const SESSION_TTL_MS = 400 * 24 * 60 * 60 * 1000; // 400 days (browser max), renewed on activity

export interface AuthenticatedRequest extends Request {
  sessionId?: string;
  sessionExpiresAt?: string;
}

function hashToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');
}

function signCookieValue(rawToken: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`cookie:${rawToken}`)
    .digest('hex');
  return `${rawToken}.${sig}`;
}

function verifyCookieValue(cookieVal: string | undefined): string | null {
  if (!cookieVal || typeof cookieVal !== 'string') return null;
  const dotIdx = cookieVal.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const rawToken = cookieVal.slice(0, dotIdx);
  const sigHex = cookieVal.slice(dotIdx + 1);
  if (!rawToken || !sigHex) return null;
  try {
    const expectedHex = crypto
      .createHmac('sha256', getSessionSecret())
      .update(`cookie:${rawToken}`)
      .digest('hex');
    const sigBuf = Buffer.from(sigHex, 'utf8');
    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
    return rawToken;
  } catch {
    return null;
  }
}

function timingSafeEqualString(aStr: string, bStr: string): boolean {
  const a = crypto.createHash('sha256').update(aStr).digest();
  const b = crypto.createHash('sha256').update(bStr).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies login using ONLY the Retina Master Password.
 * If already configured in environment or encrypted DB store, verifies against it locally.
 * If not configured yet, verifies live against Retina /result-access and persists encrypted on success.
 */
export async function verifyMasterPasswordLogin(
  candidate: string,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
  if (!trimmed || trimmed.length > 128) {
    return { ok: false, status: 400, error: 'Master password is required.' };
  }

  const configured = resolveRetinaMasterPassword();
  if (configured.value) {
    if (timingSafeEqualString(trimmed, configured.value)) {
      return { ok: true };
    }
    return { ok: false, status: 401, error: 'Invalid Retina master password.' };
  }

  const check = await verifyMasterPasswordWithRetina(trimmed);
  if (!check.reachable) {
    return {
      ok: false,
      status: 502,
      error: check.message || 'Unable to reach Retina API to verify master password.',
    };
  }
  if (!check.valid) {
    return {
      ok: false,
      status: 401,
      error: check.message || 'Invalid Retina master password.',
    };
  }

  saveRetinaMasterPassword(trimmed);
  return { ok: true };
}

function shouldUseIframeCookies(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  const isLocalhost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  if (proto === 'http' && !isLocalhost) {
    return false;
  }
  return true;
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const signed = signCookieValue(rawToken);
  const useIframeAttrs = shouldUseIframeCookies(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`,
    'HttpOnly',
    'Path=/',
  ];
  if (useIframeAttrs) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const useIframeAttrs = shouldUseIframeCookies(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (useIframeAttrs) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function issueSession(req: Request, res: Response): {
  sessionId: string;
  expiresAt: string;
  sessionToken: string;
} {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  const userAgent = String(req.headers['user-agent'] || '').slice(0, 240) || null;
  const ip =
    String(req.headers['x-forwarded-for'] || req.ip || '')
      .split(',')[0]
      .trim()
      .slice(0, 64) || null;

  createSessionRecord({
    id: sessionId,
    token_hash: tokenHash,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
    last_active_at: now.toISOString(),
    user_agent: userAgent,
    ip_address: ip,
  });

  setSessionCookie(req, res, rawToken);
  return {
    sessionId,
    expiresAt: expires.toISOString(),
    sessionToken: signCookieValue(rawToken),
  };
}

function extractSessionTokenFromRequest(req: Request): string | null {
  const cookieVal = req.cookies?.[SESSION_COOKIE_NAME];
  const fromCookie = verifyCookieValue(cookieVal);
  if (fromCookie) return fromCookie;

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const fromBearer = verifyCookieValue(bearerToken);
    if (fromBearer) return fromBearer;
  }
  return null;
}

export function revokeSessionFromRequest(req: Request, res: Response): void {
  const rawToken = extractSessionTokenFromRequest(req);
  if (rawToken) {
    deleteSessionByTokenHash(hashToken(rawToken));
  }
  clearSessionCookie(req, res);
}

export function getAuthenticatedSession(
  req: Request,
  res?: Response,
): {
  sessionId: string;
  expiresAt: string;
} | null {
  const rawToken = extractSessionTokenFromRequest(req);
  if (!rawToken) return null;
  const record = findSessionByTokenHash(hashToken(rawToken));
  if (!record) return null;
  const nextExpiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  touchSession(record.id, nextExpiresAt);
  if (res) {
    setSessionCookie(req, res, rawToken);
  }
  return { sessionId: record.id, expiresAt: nextExpiresAt };
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const session = getAuthenticatedSession(req, res);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    if (!verifyCsrfCheck(req)) {
      res.status(403).json({ error: 'Request origin verification failed.' });
      return;
    }
  }

  req.sessionId = session.sessionId;
  req.sessionExpiresAt = session.expiresAt;
  next();
}

export function verifyCsrfCheck(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

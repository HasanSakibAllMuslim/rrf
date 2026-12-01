import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  constantTimeMatch,
  createSessionToken,
  parseCookies,
  parseVerifiedSessionToken,
} from './server/auth.ts';
import {
  clearRangeSearchHistory,
  getRecentRangeSearches,
  saveRangeSearchHistory,
} from './server/db.ts';
import { SlidingWindowRateLimiter } from './server/rateLimiter.ts';
import {
  getEnvMasterPassword,
  lookupStudentFullDetails,
  lookupStudentName,
  lookupStudentRange,
  verifyMasterPasswordWithUpstream,
} from './server/retinaClient.ts';
import {
  validateMasterPassword,
  validateRollNumber,
  validateRollRange,
} from './src/lib/validation.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'retina_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

const rawSessionSecret = process.env.DASHBOARD_SESSION_SECRET?.trim();
const SESSION_SECRET =
  rawSessionSecret && rawSessionSecret !== 'replace_with_random_secret'
    ? rawSessionSecret
    : crypto.randomBytes(32).toString('hex');

const sessionStore = new Map<
  string,
  { masterPassword?: string; expiresAt: number }
>();

const loginLimiter = new SlidingWindowRateLimiter(20, 15 * 60 * 1000);
const searchLimiter = new SlidingWindowRateLimiter(900, 60 * 1000);

interface AuthenticatedRequest extends Request {
  sessionId?: string;
  sessionMasterPassword?: string | null;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function verifyMutationOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const rawHost =
    (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  const host = rawHost ? rawHost.split(',')[0].trim() : undefined;

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }

  res.status(403).json({ error: 'Invalid request origin.' });
}

function extractRequestToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME];
}

function getAuthenticatedSession(
  req: Request,
): { sid: string; masterPassword: string | null } | null {
  const token = extractRequestToken(req);
  const claims = parseVerifiedSessionToken(token, SESSION_SECRET);
  if (!claims) {
    return null;
  }

  const envMaster = getEnvMasterPassword();
  const entry = sessionStore.get(claims.sid);

  if (!envMaster) {
    if (!entry || entry.expiresAt <= Date.now() || !entry.masterPassword) {
      return null;
    }
    return { sid: claims.sid, masterPassword: entry.masterPassword };
  }

  return { sid: claims.sid, masterPassword: envMaster };
}

function requireAdminSession(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.sessionId = session.sid;
  req.sessionMasterPassword = session.masterPassword;
  next();
}

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [sid, entry] of sessionStore.entries()) {
    if (entry.expiresAt <= now) {
      sessionStore.delete(sid);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/auth/session', (req, res) => {
    const session = getAuthenticatedSession(req);
    res.json({
      authenticated: session !== null,
    });
  });

  // Single-step login using the master password, supporting both HTTP-only cookie and Bearer token
  app.post('/api/auth/login', verifyMutationOrigin, async (req, res) => {
    const ip = getClientIp(req);
    const limit = loginLimiter.check(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        error: `Too many login attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
      });
      return;
    }

    const validation = validateMasterPassword(req.body?.password);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const enteredPassword = validation.value;
    const envMaster = getEnvMasterPassword();

    if (envMaster !== null) {
      if (!constantTimeMatch(enteredPassword, envMaster)) {
        res.status(401).json({ error: 'Incorrect master password.' });
        return;
      }
    } else {
      const check = await verifyMasterPasswordWithUpstream(enteredPassword);
      if (check.unreachable) {
        res.status(502).json({
          error: 'Unable to verify password right now. Please try again.',
        });
        return;
      }
      if (!check.valid) {
        res.status(401).json({ error: 'Incorrect master password.' });
        return;
      }
    }

    cleanupExpiredSessions();
    const sid = crypto.randomBytes(16).toString('hex');
    sessionStore.set(sid, {
      masterPassword: envMaster ?? enteredPassword,
      expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
    });

    const token = createSessionToken(
      SESSION_SECRET,
      SESSION_TTL_SECONDS,
      Date.now(),
      sid,
    );
    setSessionCookie(req, res, token);
    res.json({ ok: true, token });
  });

  app.post('/api/auth/logout', verifyMutationOrigin, (req, res) => {
    const token = extractRequestToken(req);
    const claims = parseVerifiedSessionToken(token, SESSION_SECRET);
    if (claims) {
      sessionStore.delete(claims.sid);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Protected single-roll lookup
  app.get(
    '/api/student',
    requireAdminSession,
    async (req: AuthenticatedRequest, res) => {
      const ip = getClientIp(req);
      const limit = searchLimiter.check(ip);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: `Search rate limit reached. Please wait ${limit.retryAfterSeconds} seconds.`,
        });
        return;
      }

      const validation = validateRollNumber(req.query.roll);
      if (!validation.ok) {
        res.status(400).json({
          code: 'INVALID_ROLL',
          error: validation.error,
        });
        return;
      }

      const outcome = await lookupStudentName(
        validation.value,
        req.sessionMasterPassword,
      );
      if (!outcome.ok) {
        res.status(outcome.httpStatus).json({
          code: outcome.code,
          error: outcome.message,
        });
        return;
      }

      if (req.query.skipHistory !== '1') {
        saveRangeSearchHistory({
          startRoll: outcome.student.roll,
          endRoll: outcome.student.roll,
          totalCount: 1,
          results: [outcome.student],
        });
      }
      res.json({
        roll: outcome.student.roll,
        name: outcome.student.name,
      });
    },
  );

  // Protected full result lookup for a student selected from the list
  app.get(
    '/api/student/:roll/full',
    requireAdminSession,
    async (req: AuthenticatedRequest, res) => {
      const ip = getClientIp(req);
      const limit = searchLimiter.check(ip);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: `Rate limit reached. Please wait ${limit.retryAfterSeconds} seconds.`,
        });
        return;
      }

      const validation = validateRollNumber(req.params.roll);
      if (!validation.ok) {
        res.status(400).json({
          code: 'INVALID_ROLL',
          error: validation.error,
        });
        return;
      }

      const outcome = await lookupStudentFullDetails(
        validation.value,
        req.sessionMasterPassword,
      );
      if (!outcome.ok) {
        res.status(outcome.httpStatus).json({
          code: outcome.code,
          error: outcome.message,
        });
        return;
      }

      res.json(outcome.details);
    },
  );

  // Protected roll-range lookup with live NDJSON streaming
  app.get(
    '/api/students/range',
    requireAdminSession,
    async (req: AuthenticatedRequest, res) => {
      const ip = getClientIp(req);
      const limit = searchLimiter.check(ip);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: `Search rate limit reached. Please wait ${limit.retryAfterSeconds} seconds.`,
        });
        return;
      }

      const rangeCheck = validateRollRange(req.query.start, req.query.end);
      if (!rangeCheck.ok) {
        res.status(400).json({
          code: 'INVALID_ROLL',
          error: rangeCheck.error,
        });
        return;
      }

      const { startRoll, endRoll, rolls } = rangeCheck.value;
      const wantsStream = req.query.stream === '1';

      const abortController = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      if (wantsStream) {
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');

        const sendLine = (obj: unknown) => {
          if (!res.writableEnded) {
            res.write(`${JSON.stringify(obj)}\n`);
          }
        };

        sendLine({
          type: 'start',
          startRoll,
          endRoll,
          total: rolls.length,
        });

        const outcome = await lookupStudentRange(
          rolls,
          req.sessionMasterPassword ?? null,
          {
            signal: abortController.signal,
            onProgress: (progress) => {
              sendLine({ type: 'progress', ...progress });
            },
          },
        );

        if (abortController.signal.aborted) {
          res.end();
          return;
        }

        if (outcome.abortedByAuth) {
          sendLine({
            type: 'error',
            code: 'UNAUTHORIZED',
            message:
              outcome.authErrorMessage ??
              'Invalid master password. Please sign out and re-enter it.',
          });
          res.end();
          return;
        }

        saveRangeSearchHistory({
          startRoll,
          endRoll,
          totalCount: rolls.length,
          results: outcome.found,
        });

        sendLine({
          type: 'done',
          startRoll,
          endRoll,
          total: rolls.length,
          foundCount: outcome.found.length,
          results: outcome.found,
          entries: outcome.entries,
        });
        res.end();
        return;
      }

      const outcome = await lookupStudentRange(
        rolls,
        req.sessionMasterPassword ?? null,
        { signal: abortController.signal },
      );

      if (outcome.abortedByAuth) {
        res.status(502).json({
          code: 'UNAUTHORIZED',
          error:
            outcome.authErrorMessage ??
            'Invalid master password. Please sign out and re-enter it.',
        });
        return;
      }

      saveRangeSearchHistory({
        startRoll,
        endRoll,
        totalCount: rolls.length,
        results: outcome.found,
      });

      res.json({
        startRoll,
        endRoll,
        total: rolls.length,
        foundCount: outcome.found.length,
        results: outcome.found,
        entries: outcome.entries,
      });
    },
  );

  app.get('/api/history', requireAdminSession, (_req, res) => {
    const items = getRecentRangeSearches(15);
    res.json({ items });
  });

  app.post(
    '/api/history/save',
    requireAdminSession,
    verifyMutationOrigin,
    (req, res) => {
      const startCheck = validateRollNumber(req.body?.startRoll);
      const endCheck = validateRollNumber(req.body?.endRoll);
      if (!startCheck.ok || !endCheck.ok) {
        res.status(400).json({ error: 'Invalid range metadata.' });
        return;
      }

      const rawResults = Array.isArray(req.body?.results)
        ? (req.body.results as Array<Record<string, unknown>>)
        : [];
      const sanitizedResults: Array<{ roll: string; name: string }> = [];
      for (const item of rawResults) {
        if (
          typeof item === 'object' &&
          item !== null &&
          typeof item.roll === 'string' &&
          typeof item.name === 'string'
        ) {
          const rCheck = validateRollNumber(item.roll);
          const cleanName = item.name.trim();
          if (rCheck.ok && cleanName.length > 0) {
            sanitizedResults.push({ roll: rCheck.value, name: cleanName });
          }
        }
      }

      const totalCount =
        typeof req.body?.totalCount === 'number' && req.body.totalCount > 0
          ? Math.min(500, Math.floor(req.body.totalCount))
          : sanitizedResults.length;

      saveRangeSearchHistory({
        startRoll: startCheck.value,
        endRoll: endCheck.value,
        totalCount,
        results: sanitizedResults,
      });

      res.json({ ok: true });
    },
  );

  app.delete(
    '/api/history',
    requireAdminSession,
    verifyMutationOrigin,
    (_req, res) => {
      clearRangeSearchHistory();
      res.json({ ok: true });
    },
  );

  // Frontend serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RETINA STUDENT NAME FINDER listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

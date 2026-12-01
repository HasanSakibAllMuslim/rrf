import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import {
  type AuthenticatedRequest,
  getAuthenticatedSession,
  issueSession,
  requireAuth,
  revokeSessionFromRequest,
  verifyCsrfCheck,
  verifyMasterPasswordLogin,
} from './server/auth.ts';
import { ROOT_DIR, getPort, validateRetinaBaseUrl } from './server/config.ts';
import {
  clearAllSearchHistory,
  clearRetinaMasterPasswordOverride,
  deleteOtherSessions,
  deleteSearchHistoryById,
  deleteSessionById,
  getRetinaApiBaseUrl,
  getSearchHistory,
  getSearchHistoryCount,
  listActiveSessions,
  recordSearchHistory,
  resolveRetinaMasterPassword,
  saveRetinaMasterPassword,
  setSetting,
} from './server/db.ts';
import {
  RetinaApiError,
  searchStudentResults,
  testRetinaConnection,
} from './server/retinaClient.ts';

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false },
    message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
  });

  const searchRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false },
    message: { error: 'Search rate limit exceeded. Please wait a moment and try again.' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Public auth status check (never exposes secrets)
  app.get('/api/auth/status', (req, res) => {
    const session = getAuthenticatedSession(req, res);
    const master = resolveRetinaMasterPassword();
    res.json({
      authenticated: Boolean(session),
      masterPasswordConfigured: Boolean(master.value),
      sessionExpiresAt: session?.expiresAt ?? null,
    });
  });

  // Single-step login using ONLY the Retina Master Password
  app.post('/api/auth/login', authRateLimiter, async (req, res, next) => {
    try {
      if (!verifyCsrfCheck(req)) {
        res.status(403).json({ error: 'Request origin verification failed.' });
        return;
      }
      const { password } = (req.body ?? {}) as { password?: unknown };
      if (typeof password !== 'string' || password.trim().length === 0) {
        res.status(400).json({ error: 'Retina master password is required.' });
        return;
      }

      const result = await verifyMasterPasswordLogin(password);
      if (!result.ok) {
        res.status(result.status ?? 401).json({
          error: result.error || 'Invalid Retina master password.',
        });
        return;
      }

      const session = issueSession(req, res);
      res.json({
        authenticated: true,
        sessionExpiresAt: session.expiresAt,
        sessionToken: session.sessionToken,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!verifyCsrfCheck(req)) {
      res.status(403).json({ error: 'Request origin verification failed.' });
      return;
    }
    revokeSessionFromRequest(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessions = listActiveSessions().map((s) => ({
      ...s,
      isCurrent: s.id === req.sessionId,
    }));
    res.json({ sessions });
  });

  app.delete('/api/auth/sessions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id || '');
    if (targetId === 'others') {
      if (req.sessionId) {
        deleteOtherSessions(req.sessionId);
      }
      res.json({ ok: true });
      return;
    }
    if (targetId === req.sessionId) {
      res.status(400).json({ error: 'Use Sign Out to end your current session.' });
      return;
    }
    const deleted = deleteSessionById(targetId);
    if (!deleted) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Dashboard summary (real counts and config status only)
  app.get('/api/dashboard/summary', requireAuth, (_req, res) => {
    const master = resolveRetinaMasterPassword();
    res.json({
      totalSearches: getSearchHistoryCount(),
      recentSearches: getSearchHistory({ limit: 8, offset: 0 }),
      apiConfig: {
        baseUrl: getRetinaApiBaseUrl(),
        masterPasswordConfigured: Boolean(master.value),
        masterPasswordSource: master.source,
      },
    });
  });

  // Core Roll-only search endpoint (server injects Retina master password automatically)
  app.get('/api/search', requireAuth, searchRateLimiter, async (req, res) => {
    const rawRoll = req.query.roll;
    const rawPage = Number(req.query.page || 1);
    const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
    const shouldLog = req.query.log !== '0' && page === 1;

    try {
      const result = await searchStudentResults(rawRoll, page);
      if (shouldLog) {
        const totalExams =
          result.pagination?.total ??
          Math.max(result.lmsResults.length, 0) + result.directResults.length;
        recordSearchHistory({
          roll: result.roll,
          studentName: result.profile?.name ?? null,
          batch: result.profile?.batch ?? null,
          branch: result.profile?.branch ?? null,
          resultCount: totalExams,
          status: 'success',
        });
      }
      res.json(result);
    } catch (err) {
      if (err instanceof RetinaApiError) {
        if (shouldLog && typeof rawRoll === 'string' && /^\d{4,20}$/.test(rawRoll.trim())) {
          recordSearchHistory({
            roll: rawRoll.trim(),
            resultCount: 0,
            status: err.code === 'NOT_FOUND' ? 'not_found' : 'error',
            errorMessage: err.message,
          });
        }
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Search error:', err);
      res.status(500).json({ error: 'Unexpected error while searching Retina results.' });
    }
  });

  // Search history endpoints
  app.get('/api/history', requireAuth, (req, res) => {
    const limit = Number(req.query.limit || 50);
    const offset = Number(req.query.offset || 0);
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({
      total: getSearchHistoryCount(),
      items: getSearchHistory({ limit, offset, query: q }),
    });
  });

  app.delete('/api/history/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid history entry ID.' });
      return;
    }
    const deleted = deleteSearchHistoryById(id);
    if (!deleted) {
      res.status(404).json({ error: 'History entry not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/history', requireAuth, (_req, res) => {
    clearAllSearchHistory();
    res.json({ ok: true });
  });

  // Admin Retina API settings (never returns plaintext master password)
  app.get('/api/settings', requireAuth, (_req, res) => {
    const master = resolveRetinaMasterPassword();
    res.json({
      apiBaseUrl: getRetinaApiBaseUrl(),
      masterPasswordConfigured: Boolean(master.value),
      masterPasswordSource: master.source,
      envMasterPasswordAvailable: Boolean(
        process.env.RETINA_MASTER_PASSWORD?.trim() &&
          process.env.RETINA_MASTER_PASSWORD?.trim() !== 'your_master_password',
      ),
    });
  });

  app.put('/api/settings/retina', requireAuth, (req, res) => {
    const { apiBaseUrl, masterPassword, clearOverride } = (req.body ?? {}) as {
      apiBaseUrl?: unknown;
      masterPassword?: unknown;
      clearOverride?: unknown;
    };

    if (typeof apiBaseUrl === 'string' && apiBaseUrl.trim().length > 0) {
      try {
        const normalized = validateRetinaBaseUrl(apiBaseUrl);
        setSetting('retina_api_base_url', normalized);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid API Base URL.',
        });
        return;
      }
    }

    if (clearOverride === true) {
      clearRetinaMasterPasswordOverride();
    } else if (typeof masterPassword === 'string' && masterPassword.trim().length > 0) {
      if (masterPassword.trim().length > 128) {
        res.status(400).json({ error: 'Master password is too long.' });
        return;
      }
      saveRetinaMasterPassword(masterPassword);
    }

    const master = resolveRetinaMasterPassword();
    res.json({
      ok: true,
      apiBaseUrl: getRetinaApiBaseUrl(),
      masterPasswordConfigured: Boolean(master.value),
      masterPasswordSource: master.source,
    });
  });

  app.post('/api/settings/test-connection', requireAuth, searchRateLimiter, async (req, res, next) => {
    try {
      const { sampleRoll } = (req.body ?? {}) as { sampleRoll?: unknown };
      const rollStr = typeof sampleRoll === 'string' && sampleRoll.trim() ? sampleRoll.trim() : '280528';
      const result = await testRetinaConnection(rollStr);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Global Express error handler so uncaught route errors never crash the server
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error(`Express error on ${req.method} ${req.path}:`, err);
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'An unexpected server error occurred.' });
      return;
    }
    res.status(500).send('Unexpected server error.');
  });

  // Frontend serving (Vite dev middleware or production static dist)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = getPort();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Retina Private Result Dashboard server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

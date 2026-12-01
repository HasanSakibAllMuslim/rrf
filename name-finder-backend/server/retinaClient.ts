import {
  parseRetinaResponse,
  type RetinaErrorCode,
} from '../src/lib/retinaParser.ts';

const DEFAULT_BASE_URL = 'https://api.result.retinabd.org';
const REQUEST_TIMEOUT_MS = 8000;
const RANGE_CONCURRENCY = 10;

export type LookupOutcome =
  | {
      ok: true;
      student: { roll: string; name: string };
    }
  | {
      ok: false;
      httpStatus: number;
      code: RetinaErrorCode | 'NOT_CONFIGURED' | 'TIMEOUT' | 'NETWORK_ERROR';
      message: string;
    };

export interface RangeRollProgress {
  roll: string;
  status: 'found' | 'not_found' | 'error';
  name?: string;
  errorCode?: string;
  errorMessage?: string;
  completed: number;
  total: number;
}

export interface StudentExamResultItem {
  id: string;
  subject: string;
  date: string;
  mark: number;
  negative: number;
  cq: number;
  position: number | null;
  centralPosition: number | null;
  branch: string | null;
  omrImageUrl: string | null;
}

export interface StudentFullDetails {
  roll: string;
  name: string;
  batch: string | null;
  college: string | null;
  ssc: number | null;
  hsc: number | null;
  results: StudentExamResultItem[];
}

export type FullDetailsOutcome =
  | { ok: true; details: StudentFullDetails }
  | { ok: false; httpStatus: number; code: string; message: string };

function getBaseUrl(): string {
  const raw = process.env.RETINA_API_BASE_URL?.trim();
  const base = raw && raw.length > 0 ? raw : DEFAULT_BASE_URL;
  return base.replace(/\/+$/, '');
}

export function getEnvMasterPassword(): string | null {
  const val = process.env.RETINA_MASTER_PASSWORD?.trim();
  if (!val || val === 'your_master_password') {
    return null;
  }
  return val;
}

function sanitizeSafeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifies a candidate master password directly against Retina when env var is unset.
 */
export async function verifyMasterPasswordWithUpstream(
  candidatePassword: string,
): Promise<{ valid: boolean; unreachable?: boolean }> {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/basic-info?Roll=280528&Mobile=${encodeURIComponent(candidatePassword)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      return { valid: false };
    }

    if (res.ok || res.status === 404) {
      return { valid: true };
    }

    return { valid: false };
  } catch {
    return { valid: false, unreachable: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupStudentName(
  roll: string,
  sessionMasterPassword?: string | null,
  externalSignal?: AbortSignal,
): Promise<LookupOutcome> {
  const masterPassword =
    getEnvMasterPassword() ?? sessionMasterPassword?.trim() ?? null;
  if (!masterPassword) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'NOT_CONFIGURED',
      message: 'Please sign in again to continue.',
    };
  }

  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/basic-info?Roll=${encodeURIComponent(roll)}&Mobile=${encodeURIComponent(masterPassword)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return {
        ok: false,
        httpStatus: 499,
        code: 'TIMEOUT',
        message: 'Lookup was cancelled.',
      };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') ?? '';
    let payload: unknown = null;

    if (contentType.includes('application/json')) {
      try {
        payload = await response.json();
      } catch {
        return {
          ok: false,
          httpStatus: 502,
          code: 'UNEXPECTED_RESPONSE',
          message: 'Received an invalid response while looking up student.',
        };
      }
    } else {
      const text = await response.text();
      if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = null;
        }
      } else if (response.ok) {
        return {
          ok: false,
          httpStatus: 502,
          code: 'UNEXPECTED_RESPONSE',
          message: 'Received an unexpected response format.',
        };
      }
    }

    const parsed = parseRetinaResponse(response.status, payload, roll);
    if (!parsed.ok) {
      return {
        ok: false,
        httpStatus: parsed.httpStatus,
        code: parsed.code,
        message: parsed.message,
      };
    }

    return {
      ok: true,
      student: parsed.student,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        httpStatus: 504,
        code: 'TIMEOUT',
        message: 'Request timed out. Please try again.',
      };
    }

    return {
      ok: false,
      httpStatus: 502,
      code: 'NETWORK_ERROR',
      message: 'Unable to connect right now. Please check your connection.',
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function lookupStudentFullDetails(
  roll: string,
  sessionMasterPassword?: string | null,
): Promise<FullDetailsOutcome> {
  const masterPassword =
    getEnvMasterPassword() ?? sessionMasterPassword?.trim() ?? null;
  if (!masterPassword) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'NOT_CONFIGURED',
      message: 'Please sign in again to continue.',
    };
  }

  const baseUrl = getBaseUrl();
  const basicUrl = `${baseUrl}/basic-info?Roll=${encodeURIComponent(roll)}&Mobile=${encodeURIComponent(masterPassword)}`;
  const resultsUrl = `${baseUrl}/results?Roll=${encodeURIComponent(roll)}&Mobile=${encodeURIComponent(masterPassword)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const [basicRes, resultsRes] = await Promise.all([
      fetch(basicUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }),
      fetch(resultsUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }),
    ]);

    if (basicRes.status === 401 || basicRes.status === 403 || resultsRes.status === 401 || resultsRes.status === 403) {
      return {
        ok: false,
        httpStatus: 401,
        code: 'UNAUTHORIZED',
        message: 'Incorrect master password. Please sign out and re-enter it.',
      };
    }

    if (basicRes.status === 404) {
      return {
        ok: false,
        httpStatus: 404,
        code: 'NOT_FOUND',
        message: `No student found for roll ${roll}.`,
      };
    }

    if (!basicRes.ok) {
      return {
        ok: false,
        httpStatus: 502,
        code: 'UPSTREAM_ERROR',
        message: 'Unable to load student details right now.',
      };
    }

    const basicJson = (await basicRes.json().catch(() => null)) as Record<string, unknown> | null;
    const parsedName = parseRetinaResponse(basicRes.status, basicJson, roll);
    if (!parsedName.ok) {
      return {
        ok: false,
        httpStatus: parsedName.httpStatus,
        code: parsedName.code,
        message: parsedName.message,
      };
    }

    const rawResults = resultsRes.ok
      ? ((await resultsRes.json().catch(() => [])) as unknown)
      : [];

    const examList: StudentExamResultItem[] = [];
    const seenKeys = new Set<string>();

    if (Array.isArray(rawResults)) {
      for (let i = 0; i < rawResults.length; i++) {
        const item = rawResults[i];
        if (typeof item !== 'object' || item === null) continue;
        const row = item as Record<string, unknown>;
        if (row.published === false) continue;

        const subject =
          typeof row.Subject === 'string' && row.Subject.trim()
            ? row.Subject.trim()
            : 'Exam';
        const date =
          typeof row.Date === 'string' && row.Date.trim()
            ? row.Date.trim()
            : '—';
        const mark = typeof row.Mark === 'number' ? row.Mark : 0;
        const negative = typeof row.N === 'number' ? row.N : 0;
        const cq = typeof row.Cq === 'number' ? row.Cq : 0;
        const position =
          typeof row.Position === 'number' ? row.Position : null;
        const centralPosition =
          typeof row.CentralPosition === 'number' ? row.CentralPosition : null;

        let branch: string | null = null;
        if (
          typeof row.uploadBy === 'object' &&
          row.uploadBy !== null &&
          typeof (row.uploadBy as Record<string, unknown>).branch === 'string'
        ) {
          branch = ((row.uploadBy as Record<string, unknown>).branch as string).trim() || null;
        }

        const omrImageUrl = sanitizeSafeHttpsUrl(row.omrImageUrl);

        // Deduplicate identical exam records if backend returns duplicates
        const dedupKey = `${subject}|${date}|${mark}|${position ?? ''}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        examList.push({
          id: `${roll}-${i}`,
          subject,
          date,
          mark,
          negative,
          cq,
          position,
          centralPosition,
          branch,
          omrImageUrl,
        });
      }
    }

    return {
      ok: true,
      details: {
        roll: parsedName.student.roll,
        name: parsedName.student.name,
        batch:
          basicJson && typeof basicJson.Batch === 'string' && basicJson.Batch.trim()
            ? basicJson.Batch.trim()
            : null,
        college:
          basicJson && typeof basicJson.College === 'string' && basicJson.College.trim()
            ? basicJson.College.trim()
            : null,
        ssc:
          basicJson && typeof basicJson.SSC === 'number' ? basicJson.SSC : null,
        hsc:
          basicJson && typeof basicJson.HSC === 'number' ? basicJson.HSC : null,
        results: examList,
      },
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        httpStatus: 504,
        code: 'TIMEOUT',
        message: 'Request timed out. Please try again.',
      };
    }

    return {
      ok: false,
      httpStatus: 502,
      code: 'NETWORK_ERROR',
      message: 'Unable to load student details right now. Please try again.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function lookupStudentRange(
  rolls: string[],
  sessionMasterPassword: string | null,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: RangeRollProgress) => void;
  } = {},
): Promise<{
  abortedByAuth: boolean;
  authErrorMessage?: string;
  found: Array<{ roll: string; name: string }>;
  entries: Array<{
    roll: string;
    status: 'found' | 'not_found' | 'error';
    name?: string;
    errorMessage?: string;
  }>;
}> {
  const total = rolls.length;
  const orderedEntries: Array<{
    roll: string;
    status: 'found' | 'not_found' | 'error';
    name?: string;
    errorMessage?: string;
  }> = [];

  for (let i = 0; i < total; i += RANGE_CONCURRENCY) {
    if (options.signal?.aborted) break;

    const batchStart = Date.now();
    const batch = rolls.slice(i, Math.min(total, i + RANGE_CONCURRENCY));

    const batchResults = await Promise.all(
      batch.map(async (roll) => {
        let attempts = 0;
        while (!options.signal?.aborted) {
          const outcome = await lookupStudentName(
            roll,
            sessionMasterPassword,
            options.signal,
          );

          if (options.signal?.aborted) return null;

          if (outcome.ok) {
            return {
              roll,
              status: 'found' as const,
              name: outcome.student.name,
            };
          }
          if (outcome.code === 'NOT_FOUND' || outcome.code === 'MISSING_NAME') {
            return { roll, status: 'not_found' as const };
          }
          if (attempts < 2) {
            attempts++;
            const resumed = await sleepWithAbort(30000, options.signal);
            if (!resumed) return null;
            continue;
          }
          return {
            roll,
            status: 'error' as const,
            errorCode: outcome.code,
            errorMessage: outcome.message,
          };
        }
        return null;
      }),
    );

    if (options.signal?.aborted) break;

    for (const entry of batchResults) {
      if (!entry) continue;
      orderedEntries.push({
        roll: entry.roll,
        status: entry.status,
        name: entry.name,
        errorMessage: entry.errorMessage,
      });
      options.onProgress?.({
        roll: entry.roll,
        status: entry.status,
        name: entry.name,
        errorCode: entry.errorCode,
        errorMessage: entry.errorMessage,
        completed: orderedEntries.length,
        total,
      });
    }

    if (i + RANGE_CONCURRENCY < total && !options.signal?.aborted) {
      const waitMs = Math.max(0, 1000 - (Date.now() - batchStart));
      if (waitMs > 0) {
        await sleepWithAbort(waitMs, options.signal);
      }
    }
  }

  const found = orderedEntries
    .filter(
      (entry): entry is { roll: string; status: 'found'; name: string } =>
        entry.status === 'found' && typeof entry.name === 'string',
    )
    .map((entry) => ({ roll: entry.roll, name: entry.name }));

  return {
    abortedByAuth: false,
    found,
    entries: orderedEntries,
  };
}

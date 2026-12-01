import type {
  AuthSessionState,
  LookupErrorCode,
  RangeHistoryEntry,
  StudentFullDetails,
  StudentRecord,
} from '../types';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: LookupErrorCode;

  constructor(status: number, code: LookupErrorCode, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Held strictly in JS memory so iframe cookie restrictions never break active sessions
let inMemoryToken: string | null = null;

function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return headers;
}

const MUTATION_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  try {
    const data = await response.json();
    return typeof data === 'object' && data !== null
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function getAuthSession(): Promise<AuthSessionState> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('/api/namefinder/api/auth/session', {
      credentials: 'include',
      headers: buildAuthHeaders(),
      signal: controller.signal,
    });
    const data = await parseJsonSafe(res);
    return {
      authenticated: Boolean(data.authenticated),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function loginWithMasterPassword(password: string): Promise<void> {
  const res = await fetch('/api/namefinder/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ password }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Sign in failed. Please try again.',
    );
  }

  if (typeof data.token === 'string' && data.token.length > 0) {
    inMemoryToken = data.token;
  }
}

export async function logoutAdmin(): Promise<void> {
  const headers = buildAuthHeaders(MUTATION_HEADERS);
  inMemoryToken = null;
  await fetch('/api/namefinder/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers,
  }).catch(() => {});
}

export async function lookupSingleStudent(
  roll: string,
  signal?: AbortSignal,
): Promise<StudentRecord> {
  const res = await fetch(
    `/api/namefinder/api/student?roll=${encodeURIComponent(roll)}&skipHistory=1`,
    {
      credentials: 'include',
      headers: buildAuthHeaders(),
      signal,
    },
  );

  if (res.status === 401) {
    inMemoryToken = null;
    throw new ApiRequestError(
      401,
      'AUTH_REQUIRED',
      'Your session has expired. Please sign in again.',
    );
  }

  const data = await parseJsonSafe(res);

  if (!res.ok) {
    const code =
      typeof data.code === 'string'
        ? (data.code as LookupErrorCode)
        : 'UNEXPECTED_RESPONSE';
    const message =
      typeof data.error === 'string'
        ? data.error
        : 'Unable to retrieve student name.';
    throw new ApiRequestError(res.status, code, message);
  }

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const returnedRoll = typeof data.roll === 'string' ? data.roll.trim() : roll;

  if (!name) {
    throw new ApiRequestError(
      502,
      'MISSING_NAME',
      'Student name was missing for this roll number.',
    );
  }

  return { roll: returnedRoll, name };
}

export async function saveRangeProgress(payload: {
  startRoll: string;
  endRoll: string;
  totalCount: number;
  results: StudentRecord[];
}): Promise<void> {
  const res = await fetch('/api/namefinder/api/history/save', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders(MUTATION_HEADERS),
    body: JSON.stringify(payload),
  });

  if (res.status === 401) {
    inMemoryToken = null;
    throw new ApiRequestError(401, 'AUTH_REQUIRED', 'Session expired.');
  }
}

export async function getStudentFullDetails(
  roll: string,
  signal?: AbortSignal,
): Promise<StudentFullDetails> {
  const res = await fetch(`/api/namefinder/api/student/${encodeURIComponent(roll)}/full`, {
    credentials: 'include',
    headers: buildAuthHeaders(),
    signal,
  });

  if (res.status === 401) {
    inMemoryToken = null;
    throw new ApiRequestError(
      401,
      'AUTH_REQUIRED',
      'Your session has expired. Please sign in again.',
    );
  }

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    const code =
      typeof data.code === 'string'
        ? (data.code as LookupErrorCode)
        : 'UNEXPECTED_RESPONSE';
    const message =
      typeof data.error === 'string'
        ? data.error
        : 'Unable to load student result.';
    throw new ApiRequestError(res.status, code, message);
  }

  return data as unknown as StudentFullDetails;
}

export async function getRecentHistory(): Promise<RangeHistoryEntry[]> {
  const res = await fetch('/api/namefinder/api/history', {
    credentials: 'include',
    headers: buildAuthHeaders(),
  });

  if (res.status === 401) {
    inMemoryToken = null;
    throw new ApiRequestError(401, 'AUTH_REQUIRED', 'Session expired.');
  }

  if (!res.ok) {
    return [];
  }

  const data = await parseJsonSafe(res);
  if (!Array.isArray(data.items)) {
    return [];
  }

  return data.items as RangeHistoryEntry[];
}

export async function clearRecentHistory(): Promise<void> {
  const res = await fetch('/api/namefinder/api/history', {
    method: 'DELETE',
    credentials: 'include',
    headers: buildAuthHeaders(MUTATION_HEADERS),
  });

  if (res.status === 401) {
    inMemoryToken = null;
    throw new ApiRequestError(401, 'AUTH_REQUIRED', 'Session expired.');
  }
}

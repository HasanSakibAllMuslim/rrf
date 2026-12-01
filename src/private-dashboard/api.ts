import type {
  AuthStatus,
  ConnectionTestResult,
  DashboardSummary,
  RetinaSearchResult,
  RetinaSettings,
  SearchHistoryEntry,
  SessionInfo,
} from './types';

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// In-memory session token fallback for iframe environments that block third-party cookies.
// Never persisted to localStorage or sessionStorage.
let memorySessionToken: string | null = null;

export function clearMemorySessionToken(): void {
  memorySessionToken = null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (memorySessionToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${memorySessionToken}`;
  }
  if (method !== 'GET' && method !== 'HEAD' && init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      signal: controller.signal,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError('Request timed out. Please try again.', 504, 'TIMEOUT');
    }
    throw new ApiClientError('Unable to reach the dashboard server.', 503, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/dashboard/api/search')) {
      memorySessionToken = null;
    }
    const msg =
      typeof data.error === 'string'
        ? data.error
        : typeof data.message === 'string'
          ? data.message
          : `Request failed (${res.status})`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new ApiClientError(msg, res.status, code);
  }

  return data as T;
}

export const api = {
  getAuthStatus: () => request<AuthStatus>('/api/dashboard/api/auth/status'),

  login: async (password: string) => {
    const res = await request<{
      authenticated: boolean;
      sessionExpiresAt: string;
      sessionToken?: string;
    }>('/api/dashboard/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (res.sessionToken) {
      memorySessionToken = res.sessionToken;
    }
    return res;
  },

  logout: async () => {
    try {
      return await request<{ ok: boolean }>('/api/dashboard/api/auth/logout', { method: 'POST' });
    } finally {
      memorySessionToken = null;
    }
  },

  getSessions: () => request<{ sessions: SessionInfo[] }>('/api/dashboard/api/auth/sessions'),

  revokeSession: (id: string) =>
    request<{ ok: boolean }>(`/api/dashboard/api/auth/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getDashboardSummary: () => request<DashboardSummary>('/api/dashboard/api/dashboard/summary'),

  searchRoll: (roll: string, page = 1, log = true) => {
    const params = new URLSearchParams({
      roll: roll.trim(),
      page: String(page),
      log: log ? '1' : '0',
    });
    return request<RetinaSearchResult>(`/api/dashboard/api/search?${params.toString()}`);
  },

  getHistory: (query = '', limit = 50, offset = 0) => {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    if (query.trim()) params.set('q', query.trim());
    return request<{ total: number; items: SearchHistoryEntry[] }>(
      `/api/dashboard/api/history?${params.toString()}`,
    );
  },

  deleteHistoryItem: (id: number) =>
    request<{ ok: boolean }>(`/api/dashboard/api/history/${id}`, { method: 'DELETE' }),

  clearHistory: () => request<{ ok: boolean }>('/api/dashboard/api/history', { method: 'DELETE' }),

  getSettings: () => request<RetinaSettings>('/api/dashboard/api/settings'),

  updateRetinaSettings: (payload: {
    apiBaseUrl?: string;
    masterPassword?: string;
    clearOverride?: boolean;
  }) =>
    request<{
      ok: boolean;
      apiBaseUrl: string;
      masterPasswordConfigured: boolean;
      masterPasswordSource: 'database' | 'env' | 'none';
    }>('/api/dashboard/api/settings/retina', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testRetinaConnection: (sampleRoll?: string) =>
    request<ConnectionTestResult>('/api/dashboard/api/settings/test-connection', {
      method: 'POST',
      body: JSON.stringify({ sampleRoll }),
    }),
};

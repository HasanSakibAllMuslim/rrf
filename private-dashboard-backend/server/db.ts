import Database from 'better-sqlite3';
import fs from 'node:fs';
import {
  DATA_DIR,
  DB_PATH,
  DEFAULT_RETINA_API_BASE_URL,
  decryptSecret,
  encryptSecret,
  validateRetinaBaseUrl,
} from './config.ts';

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL,
    user_agent TEXT,
    ip_address TEXT
  );

  CREATE TABLE IF NOT EXISTS search_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roll TEXT NOT NULL,
    student_name TEXT,
    batch TEXT,
    branch TEXT,
    result_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    error_message TEXT,
    searched_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  CREATE INDEX IF NOT EXISTS idx_history_searched_at ON search_history(searched_at DESC);
  CREATE INDEX IF NOT EXISTS idx_history_roll ON search_history(roll);
`);

const stmtGetSetting = db.prepare<[string], { value: string; updated_at: string }>(
  'SELECT value, updated_at FROM settings WHERE key = ?',
);
const stmtUpsertSetting = db.prepare<[string, string, string]>(
  `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
   ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
);
const stmtDeleteSetting = db.prepare<[string]>('DELETE FROM settings WHERE key = ?');

export function getSetting(key: string): string | null {
  const row = stmtGetSetting.get(key);
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  stmtUpsertSetting.run(key, value, new Date().toISOString());
}

export function deleteSetting(key: string): void {
  stmtDeleteSetting.run(key);
}

/**
 * Atomically sets admin_password_hash only if it does not already exist.
 */
export function claimInitialAdminPasswordHash(hash: string): boolean {
  const tx = db.transaction(() => {
    const existing = stmtGetSetting.get('admin_password_hash');
    if (existing) {
      return false;
    }
    stmtUpsertSetting.run('admin_password_hash', hash, new Date().toISOString());
    return true;
  });
  return tx();
}

export function getRetinaApiBaseUrl(): string {
  const dbVal = getSetting('retina_api_base_url');
  if (dbVal) {
    try {
      return validateRetinaBaseUrl(dbVal);
    } catch {
      return DEFAULT_RETINA_API_BASE_URL;
    }
  }
  const envVal = process.env.RETINA_API_BASE_URL?.trim();
  if (envVal) {
    try {
      return validateRetinaBaseUrl(envVal);
    } catch {
      return DEFAULT_RETINA_API_BASE_URL;
    }
  }
  return DEFAULT_RETINA_API_BASE_URL;
}

export interface MasterPasswordResolution {
  value: string | null;
  source: 'database' | 'env' | 'none';
}

export function resolveRetinaMasterPassword(): MasterPasswordResolution {
  const encryptedDb = getSetting('retina_master_password_enc');
  if (encryptedDb) {
    const decrypted = decryptSecret(encryptedDb);
    if (decrypted && decrypted.trim().length > 0) {
      return { value: decrypted.trim(), source: 'database' };
    }
  }
  const envPass = process.env.RETINA_MASTER_PASSWORD?.trim();
  if (envPass && envPass !== 'your_master_password') {
    return { value: envPass, source: 'env' };
  }
  return { value: null, source: 'none' };
}

export function saveRetinaMasterPassword(password: string): void {
  const encrypted = encryptSecret(password.trim());
  setSetting('retina_master_password_enc', encrypted);
}

export function clearRetinaMasterPasswordOverride(): void {
  deleteSetting('retina_master_password_enc');
}

export interface SessionRecord {
  id: string;
  token_hash: string;
  created_at: string;
  expires_at: string;
  last_active_at: string;
  user_agent: string | null;
  ip_address: string | null;
}

const stmtInsertSession = db.prepare<
  [string, string, string, string, string, string | null, string | null]
>(
  `INSERT INTO sessions (id, token_hash, created_at, expires_at, last_active_at, user_agent, ip_address)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
);
const stmtFindSessionByHash = db.prepare<[string], SessionRecord>(
  'SELECT * FROM sessions WHERE token_hash = ?',
);
const stmtTouchSession = db.prepare<[string, string, string]>(
  'UPDATE sessions SET last_active_at = ?, expires_at = ? WHERE id = ?',
);
const stmtDeleteSessionById = db.prepare<[string]>('DELETE FROM sessions WHERE id = ?');
const stmtDeleteSessionByHash = db.prepare<[string]>('DELETE FROM sessions WHERE token_hash = ?');
const stmtDeleteOtherSessions = db.prepare<[string]>('DELETE FROM sessions WHERE id != ?');
const stmtListActiveSessions = db.prepare<[], Omit<SessionRecord, 'token_hash'>>(
  `SELECT id, created_at, expires_at, last_active_at, user_agent, ip_address
   FROM sessions ORDER BY last_active_at DESC`,
);

export function createSessionRecord(record: SessionRecord): void {
  stmtInsertSession.run(
    record.id,
    record.token_hash,
    record.created_at,
    record.expires_at,
    record.last_active_at,
    record.user_agent,
    record.ip_address,
  );
}

export function findSessionByTokenHash(tokenHash: string): SessionRecord | null {
  const row = stmtFindSessionByHash.get(tokenHash);
  return row ?? null;
}

export function touchSession(id: string, nextExpiresAt: string): void {
  stmtTouchSession.run(new Date().toISOString(), nextExpiresAt, id);
}

export function deleteSessionById(id: string): boolean {
  const info = stmtDeleteSessionById.run(id);
  return info.changes > 0;
}

export function deleteSessionByTokenHash(tokenHash: string): void {
  stmtDeleteSessionByHash.run(tokenHash);
}

export function deleteOtherSessions(keepSessionId: string): void {
  stmtDeleteOtherSessions.run(keepSessionId);
}

export function listActiveSessions(): Array<Omit<SessionRecord, 'token_hash'>> {
  return stmtListActiveSessions.all();
}

export interface SearchHistoryEntry {
  id: number;
  roll: string;
  student_name: string | null;
  batch: string | null;
  branch: string | null;
  result_count: number;
  status: string;
  error_message: string | null;
  searched_at: string;
}

const stmtInsertHistory = db.prepare<
  [string, string | null, string | null, string | null, number, string, string | null, string]
>(
  `INSERT INTO search_history (roll, student_name, batch, branch, result_count, status, error_message, searched_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
);
const stmtCountHistory = db.prepare<[], { total: number }>(
  'SELECT COUNT(*) as total FROM search_history',
);
const stmtListHistory = db.prepare<[number, number], SearchHistoryEntry>(
  'SELECT * FROM search_history ORDER BY id DESC LIMIT ? OFFSET ?',
);
const stmtSearchHistoryByRoll = db.prepare<[string, number, number], SearchHistoryEntry>(
  'SELECT * FROM search_history WHERE roll LIKE ? OR COALESCE(student_name, \'\') LIKE ? ORDER BY id DESC LIMIT ? OFFSET ?',
);
const stmtDeleteHistoryItem = db.prepare<[number]>('DELETE FROM search_history WHERE id = ?');
const stmtClearHistory = db.prepare<[]>('DELETE FROM search_history');

export function recordSearchHistory(entry: {
  roll: string;
  studentName?: string | null;
  batch?: string | null;
  branch?: string | null;
  resultCount: number;
  status: 'success' | 'not_found' | 'error';
  errorMessage?: string | null;
}): void {
  stmtInsertHistory.run(
    entry.roll,
    entry.studentName ?? null,
    entry.batch ?? null,
    entry.branch ?? null,
    entry.resultCount,
    entry.status,
    entry.errorMessage ?? null,
    new Date().toISOString(),
  );
}

export function getSearchHistoryCount(): number {
  return stmtCountHistory.get()?.total ?? 0;
}

export function getSearchHistory(options?: {
  limit?: number;
  offset?: number;
  query?: string;
}): SearchHistoryEntry[] {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
  const offset = Math.max(options?.offset ?? 0, 0);
  const q = options?.query?.trim();
  if (q) {
    const pattern = `%${q}%`;
    return db
      .prepare<[string, string, number, number], SearchHistoryEntry>(
        `SELECT * FROM search_history
         WHERE roll LIKE ? OR COALESCE(student_name, '') LIKE ?
         ORDER BY id DESC LIMIT ? OFFSET ?`,
      )
      .all(pattern, pattern, limit, offset);
  }
  return stmtListHistory.all(limit, offset);
}

export function deleteSearchHistoryById(id: number): boolean {
  const info = stmtDeleteHistoryItem.run(id);
  return info.changes > 0;
}

export function clearAllSearchHistory(): void {
  stmtClearHistory.run();
}

// Keep unused prepared statement referenced cleanly
void stmtSearchHistoryByRoll;

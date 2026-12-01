import type { LookupErrorCode, RangeRollEntry, StudentRecord } from '../types';

export const BATCH_SIZE = 10;
export const BATCH_INTERVAL_MS = 1000;
export const REJECTION_COOLDOWN_MS = 30000;
export const MAX_CONSECUTIVE_REJECTIONS = 3;

export function isMissingStudentCode(code: LookupErrorCode): boolean {
  return code === 'NOT_FOUND' || code === 'MISSING_NAME';
}

export function isRetryableRejection(code: LookupErrorCode): boolean {
  return (
    code === 'UNAUTHORIZED' ||
    code === 'RATE_LIMITED' ||
    code === 'UPSTREAM_ERROR' ||
    code === 'TIMEOUT' ||
    code === 'NETWORK_ERROR' ||
    code === 'UNEXPECTED_RESPONSE'
  );
}

/**
 * Computes remaining wait time (ms) so a batch of 10 rolls does not exceed 10 rolls/sec.
 */
export function computeBatchWaitMs(
  elapsedMs: number,
  intervalMs: number = BATCH_INTERVAL_MS,
): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    return intervalMs;
  }
  return Math.max(0, intervalMs - elapsedMs);
}

/**
 * Merges a newly found student record into an existing list while avoiding duplicates
 * and preserving ascending roll order.
 */
export function mergeFoundStudent(
  existing: StudentRecord[],
  incoming: StudentRecord,
): StudentRecord[] {
  if (
    existing.length === 0 ||
    BigInt(existing[existing.length - 1].roll) < BigInt(incoming.roll)
  ) {
    return [...existing, incoming];
  }

  const withoutDuplicate = existing.filter((item) => item.roll !== incoming.roll);
  const next = [...withoutDuplicate, incoming];
  next.sort((a, b) => {
    const numA = BigInt(a.roll);
    const numB = BigInt(b.roll);
    if (numA < numB) return -1;
    if (numA > numB) return 1;
    return 0;
  });
  return next;
}

/**
 * Merges a batch of settled range entries in ascending numeric roll order without duplicates.
 */
export function mergeRangeEntries(
  existing: RangeRollEntry[],
  updates: RangeRollEntry[],
): RangeRollEntry[] {
  if (updates.length === 0) return existing;
  const map = new Map<string, RangeRollEntry>();
  for (const item of existing) {
    map.set(item.roll, item);
  }
  for (const item of updates) {
    map.set(item.roll, item);
  }
  const merged = Array.from(map.values());
  merged.sort((a, b) => {
    const numA = BigInt(a.roll);
    const numB = BigInt(b.roll);
    if (numA < numB) return -1;
    if (numA > numB) return 1;
    return 0;
  });
  return merged;
}

function matchesStudentTokens(
  tokens: string[],
  roll: string,
  name?: string,
): boolean {
  const lowerName = (name ?? '').toLowerCase();
  const lowerRoll = roll.toLowerCase();
  return tokens.every(
    (token) => lowerName.includes(token) || lowerRoll.includes(token),
  );
}

/**
 * Filters found students by partial name or roll query (case-insensitive, multi-token).
 */
export function filterFoundStudents(
  students: StudentRecord[],
  query: string,
): StudentRecord[] {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return students;
  const tokens = normalized.split(' ');
  return students.filter((student) =>
    matchesStudentTokens(tokens, student.roll, student.name),
  );
}

/**
 * Filters checked range entries by partial name or roll query.
 */
export function filterRangeEntries(
  entries: RangeRollEntry[],
  query: string,
): RangeRollEntry[] {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalized) return entries;
  const tokens = normalized.split(' ');
  return entries.filter((entry) =>
    matchesStudentTokens(tokens, entry.roll, entry.name),
  );
}

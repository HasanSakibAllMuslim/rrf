export interface AuthSessionState {
  authenticated: boolean;
}

export interface StudentRecord {
  roll: string;
  name: string;
}

export interface RangeRollEntry {
  roll: string;
  status: 'found' | 'not_found' | 'error';
  name?: string;
  errorMessage?: string;
}

export interface RangeSearchResult {
  startRoll: string;
  endRoll: string;
  total: number;
  completed: number;
  inProgress: boolean;
  cooldownSeconds: number | null;
  nextRollSeconds: number | null;
  pausedMessage: string | null;
  resumeFromIndex: number | null;
  results: StudentRecord[];
  entries: RangeRollEntry[];
}

export interface RangeHistoryEntry {
  id: number;
  startRoll: string;
  endRoll: string;
  totalCount: number;
  foundCount: number;
  results: StudentRecord[];
  searchedAt: string;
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

export type LookupErrorCode =
  | 'INVALID_ROLL'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'MISSING_NAME'
  | 'UNEXPECTED_RESPONSE'
  | 'UPSTREAM_ERROR'
  | 'NOT_CONFIGURED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'AUTH_REQUIRED';

export interface LookupErrorState {
  code: LookupErrorCode;
  message: string;
}

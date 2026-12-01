export type PageId =
  | 'home'
  | 'search'
  | 'profile'
  | 'results'
  | 'omr'
  | 'history'
  | 'api-settings'
  | 'security';

export interface AuthStatus {
  authenticated: boolean;
  masterPasswordConfigured: boolean;
  sessionExpiresAt: string | null;
}

export interface StudentProfile {
  name: string | null;
  roll: string;
  programCode: string | null;
  batch: string | null;
  sid: string | null;
  username: string | null;
  studentId: string | null;
  admissionId: string | null;
  college: string | null;
  branch: string | null;
  branchId: string | null;
  session: string | null;
  courseName: string | null;
  courseId: string | null;
  admissionStatus: string | null;
  ssc: number | string | null;
  hsc: number | string | null;
  attempt: number | string | null;
  studentMobile: string | null;
  studentMobile2: string | null;
  extraFields: Array<{ label: string; value: string }>;
}

export interface NormalizedExamRecord {
  id: string;
  source: 'lms' | 'direct';
  examId: string | null;
  offlineExamId: string | null;
  finalResultId: string | null;
  questionPaperId: string | null;
  questionPaperSetId: string | null;
  examTitle: string;
  subject: string | null;
  paper: string | null;
  paperCode: string | null;
  set: string | null;
  setCode: string | null;
  groupName: string | null;
  mode: string | null;
  resultType: string | null;
  status: string | null;
  durationMinutes: number | null;
  negativeMarkPerQuestion: number | null;
  isPracticeExam: boolean | null;
  isAssessed: boolean | null;
  published: boolean | null;
  totalMarks: number | null;
  passMarks: number | null;
  obtainedMarks: number | null;
  cqMarks: number | null;
  negativeMarks: number | null;
  overallRank: number | null;
  legacyPosition: number | null;
  batchRank: number | null;
  branchRank: number | null;
  centralRank: number | null;
  nationalRank: number | null;
  batchTotal: number | null;
  branchTotal: number | null;
  nationalTotal: number | null;
  branchHighest: number | null;
  nationalHighest: number | null;
  startsAt: string | null;
  endsAt: string | null;
  examDate: string | null;
  publishedAt: string | null;
  submittedAt: string | null;
  rankingGeneratedAt: string | null;
  centralRankingUpdated: string | null;
  uploadedBy: string | null;
  uploadedByEmail: string | null;
  uploadedByBranch: string | null;
  publishedBy: string | null;
  publishedByEmail: string | null;
  publishedByBranch: string | null;
  hasOMR: boolean;
  omrImageUrl: string | null;
  processedImageUrl: string | null;
}

export interface PaginationLink {
  url: string | null;
  label: string;
  active: boolean;
  page: number | null;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  from: number | null;
  to: number | null;
  links: PaginationLink[];
}

export interface RetinaSearchResult {
  roll: string;
  teacherAccess: boolean;
  profile: StudentProfile | null;
  lmsResults: NormalizedExamRecord[];
  directResults: NormalizedExamRecord[];
  pagination: PaginationMeta | null;
  warnings: string[];
}

export interface SearchHistoryEntry {
  id: number;
  roll: string;
  student_name: string | null;
  batch: string | null;
  branch: string | null;
  result_count: number;
  status: 'success' | 'not_found' | 'error' | string;
  error_message: string | null;
  searched_at: string;
}

export interface DashboardSummary {
  totalSearches: number;
  recentSearches: SearchHistoryEntry[];
  apiConfig: {
    baseUrl: string;
    masterPasswordConfigured: boolean;
    masterPasswordSource: 'database' | 'env' | 'none';
  };
}

export interface RetinaSettings {
  apiBaseUrl: string;
  masterPasswordConfigured: boolean;
  masterPasswordSource: 'database' | 'env' | 'none';
  envMasterPasswordAvailable: boolean;
}

export interface ConnectionTestResult {
  ok: boolean;
  baseUrl: string;
  teacherAccess: boolean;
  latencyMs: number;
  message: string;
}

export interface SessionInfo {
  id: string;
  created_at: string;
  expires_at: string;
  last_active_at: string;
  user_agent: string | null;
  ip_address: string | null;
  isCurrent: boolean;
}

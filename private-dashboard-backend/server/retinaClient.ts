import { getRetinaApiBaseUrl, resolveRetinaMasterPassword } from './db.ts';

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

export class RetinaApiError extends Error {
  status: number;
  code:
    | 'INVALID_ROLL'
    | 'MISSING_MASTER_PASSWORD'
    | 'INVALID_MASTER_PASSWORD'
    | 'NOT_FOUND'
    | 'UNAUTHORIZED'
    | 'RATE_LIMITED'
    | 'TIMEOUT'
    | 'UPSTREAM_ERROR'
    | 'NETWORK_ERROR';

  constructor(message: string, status: number, code: RetinaApiError['code']) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function validateRollNumber(rawRoll: unknown): string {
  if (typeof rawRoll !== 'string' && typeof rawRoll !== 'number') {
    throw new RetinaApiError('Please enter a valid student Roll Number.', 400, 'INVALID_ROLL');
  }
  const cleaned = String(rawRoll).trim();
  if (!/^\d{4,20}$/.test(cleaned)) {
    throw new RetinaApiError(
      'Roll Number must contain 4 to 20 digits only.',
      400,
      'INVALID_ROLL',
    );
  }
  return cleaned;
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toOptionalBoolean(val: unknown): boolean | null {
  if (typeof val === 'boolean') return val;
  return null;
}

function toNonEmptyString(val: unknown): string | null {
  if (typeof val === 'string') {
    const t = val.trim();
    return t.length > 0 ? t : null;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  return null;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function extractPageNumber(urlStr: string | null): number | null {
  if (!urlStr) return null;
  try {
    const u = new URL(urlStr);
    const p = Number(u.searchParams.get('page'));
    return Number.isInteger(p) && p > 0 ? p : null;
  } catch {
    const m = urlStr.match(/[?&]page=(\d+)/);
    return m ? Number(m[1]) : null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init.headers || {}),
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new RetinaApiError(
        'Retina API request timed out. Please try again.',
        504,
        'TIMEOUT',
      );
    }
    throw new RetinaApiError(
      'Unable to reach the Retina API server. Check network connectivity and API URL.',
      502,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function safeParseJson(res: globalThis.Response): Promise<unknown> {
  try {
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return { message: text.slice(0, 200) };
    }
  } catch {
    return null;
  }
}

function mapRetinaFailure(status: number, body: unknown, context: string): RetinaApiError {
  const msg =
    body && typeof body === 'object' && 'message' in body
      ? String((body as { message?: unknown }).message || '')
      : '';
  const lower = msg.toLowerCase();

  if (status === 429) {
    return new RetinaApiError(
      'Retina API rate limit reached. Please wait a moment before searching again.',
      429,
      'RATE_LIMITED',
    );
  }
  if (status === 401 || status === 403 || lower.includes('invalid credentials')) {
    return new RetinaApiError(
      `${context}: Roll Number not found or Master Password was rejected by Retina API.`,
      401,
      'UNAUTHORIZED',
    );
  }
  if (status === 404) {
    return new RetinaApiError('Student record not found for this Roll Number.', 404, 'NOT_FOUND');
  }
  if (status >= 500) {
    return new RetinaApiError(
      'Retina API server returned an internal error. Please try again later.',
      502,
      'UPSTREAM_ERROR',
    );
  }
  return new RetinaApiError(
    msg || `Retina API returned status ${status}.`,
    status >= 400 ? status : 502,
    'UPSTREAM_ERROR',
  );
}

function normalizeLmsExam(item: Record<string, unknown>, idx: number): NormalizedExamRecord {
  const exam = asRecord(item.exam);
  const examResult = asRecord(item.examResult);
  const paperObj =
    Object.keys(asRecord(item.paper)).length > 0
      ? asRecord(item.paper)
      : asRecord(examResult.paper);
  const ranking =
    Object.keys(asRecord(item.ranking)).length > 0
      ? asRecord(item.ranking)
      : asRecord(examResult.ranking);
  const images = asRecord(item.images);
  const subjectObj = asRecord(exam.subjectId);

  const omrImageUrl = sanitizeImageUrl(images.omrImageUrl ?? item.omrImageUrl);
  const processedImageUrl = sanitizeImageUrl(
    images.processedImageUrl ?? item.processedImageUrl,
  );

  return {
    id:
      toNonEmptyString(examResult._id) ||
      toNonEmptyString(item.examId) ||
      toNonEmptyString(item.offlineExamId) ||
      `lms-${idx}`,
    source: 'lms',
    examId: toNonEmptyString(item.examId ?? exam._id ?? examResult.examId),
    offlineExamId: toNonEmptyString(item.offlineExamId ?? examResult.offlineExamId),
    finalResultId: toNonEmptyString(examResult.finalResultId),
    questionPaperId: toNonEmptyString(
      item.questionPaperId ?? paperObj.questionPaperId ?? examResult.questionPaperId,
    ),
    questionPaperSetId: toNonEmptyString(
      item.questionPaperSetId ?? paperObj.questionPaperSetId ?? examResult.questionPaperSetId,
    ),
    examTitle: toNonEmptyString(exam.title) || toNonEmptyString(item.title) || 'Exam',
    subject:
      toNonEmptyString(exam.subjectName) ||
      toNonEmptyString(subjectObj.title) ||
      toNonEmptyString(subjectObj.commonName),
    paper:
      toNonEmptyString(paperObj.title) ||
      toNonEmptyString(paperObj.name) ||
      toNonEmptyString(item.paperName) ||
      toNonEmptyString(examResult.paperName),
    paperCode: toNonEmptyString(paperObj.code),
    set: toNonEmptyString(paperObj.setName),
    setCode: toNonEmptyString(paperObj.setCode),
    groupName: toNonEmptyString(item.groupName),
    mode: toNonEmptyString(exam.mode),
    resultType: toNonEmptyString(item.resultType),
    status: toNonEmptyString(item.status),
    durationMinutes: toFiniteNumber(item.duration),
    negativeMarkPerQuestion: toFiniteNumber(exam.negativeMarkPerQuestion),
    isPracticeExam: toOptionalBoolean(exam.isPracticeExam),
    isAssessed: toOptionalBoolean(examResult.isAssessed),
    published: toNonEmptyString(item.status) === 'resultPublished' ? true : null,
    totalMarks: toFiniteNumber(exam.totalMarks),
    passMarks: toFiniteNumber(exam.passMark),
    obtainedMarks: toFiniteNumber(item.marksObtained ?? examResult.marksObtained),
    cqMarks: toFiniteNumber(examResult.cqMarks ?? item.Cq),
    negativeMarks: toFiniteNumber(examResult.negativeMarks ?? item.negativeMarks),
    overallRank: toFiniteNumber(item.rank ?? examResult.rank),
    legacyPosition: toFiniteNumber(examResult.legacyPosition),
    batchRank: toFiniteNumber(item.batchRank ?? ranking.batchRank ?? examResult.batchRank),
    branchRank: toFiniteNumber(item.branchRank ?? ranking.branchRank ?? examResult.branchRank),
    centralRank: toFiniteNumber(
      item.centralRank ?? ranking.centralRank ?? examResult.centralRank,
    ),
    nationalRank: toFiniteNumber(
      item.nationalRank ?? ranking.nationalRank ?? examResult.nationalRank,
    ),
    batchTotal: toFiniteNumber(ranking.batchTotal),
    branchTotal: toFiniteNumber(ranking.branchTotal),
    nationalTotal: toFiniteNumber(ranking.nationalTotal ?? ranking.centralTotal),
    branchHighest: toFiniteNumber(item.branchHighest ?? examResult.branchHighest),
    nationalHighest: toFiniteNumber(item.nationalHighest ?? examResult.nationalHighest),
    startsAt: toNonEmptyString(item.startsAt),
    endsAt: toNonEmptyString(item.endsAt),
    examDate: toNonEmptyString(item.startsAt),
    publishedAt: toNonEmptyString(item.publishedAt ?? examResult.publishedAt),
    submittedAt: toNonEmptyString(item.submittedAt ?? examResult.submittedAt),
    rankingGeneratedAt: toNonEmptyString(ranking.generatedAt),
    centralRankingUpdated: null,
    uploadedBy: null,
    uploadedByEmail: null,
    uploadedByBranch: null,
    publishedBy: null,
    publishedByEmail: null,
    publishedByBranch: null,
    hasOMR: Boolean(omrImageUrl || processedImageUrl),
    omrImageUrl,
    processedImageUrl,
  };
}

function normalizeDirectExam(item: Record<string, unknown>, idx: number): NormalizedExamRecord {
  const uploadBy = asRecord(item.uploadBy);
  const publishedBy = asRecord(item.publishedBy);

  const omrImageUrl = sanitizeImageUrl(item.omrImageUrl);
  const processedImageUrl = sanitizeImageUrl(item.processedImageUrl);

  const uploadUserName = toNonEmptyString(uploadBy.userName);
  const uploadEmail = toNonEmptyString(uploadBy.email);
  const uploadBranch = toNonEmptyString(uploadBy.branch);
  const uploadLabel = [uploadUserName, uploadBranch].filter(Boolean).join(' · ');

  const pubUserName = toNonEmptyString(publishedBy.userName);
  const pubEmail = toNonEmptyString(publishedBy.email);
  const pubBranch = toNonEmptyString(publishedBy.branch);
  const publishLabel = [pubUserName, pubBranch].filter(Boolean).join(' · ');

  return {
    id: toNonEmptyString(item._id) || `direct-${idx}`,
    source: 'direct',
    examId: toNonEmptyString(item._id),
    offlineExamId: null,
    finalResultId: null,
    questionPaperId: null,
    questionPaperSetId: null,
    examTitle: toNonEmptyString(item.Subject) || 'Class Test',
    subject: toNonEmptyString(item.Subject),
    paper: toNonEmptyString(item.Paper),
    paperCode: null,
    set: toNonEmptyString(item.Set),
    setCode: null,
    groupName: null,
    mode: 'offline',
    resultType: 'class_test',
    status: item.published === true ? 'resultPublished' : null,
    durationMinutes: null,
    negativeMarkPerQuestion: null,
    isPracticeExam: null,
    isAssessed: null,
    published: toOptionalBoolean(item.published),
    totalMarks: toFiniteNumber(item.TotalMarks),
    passMarks: toFiniteNumber(item.PassMarks),
    obtainedMarks: toFiniteNumber(item.Mark),
    cqMarks: toFiniteNumber(item.Cq),
    negativeMarks: toFiniteNumber(item.N),
    overallRank: null,
    legacyPosition: null,
    batchRank: toFiniteNumber(item.Position),
    branchRank: null,
    centralRank: toFiniteNumber(item.CentralPosition),
    nationalRank: toFiniteNumber(item.CentralPosition),
    batchTotal: null,
    branchTotal: null,
    nationalTotal: null,
    branchHighest: null,
    nationalHighest: null,
    startsAt: null,
    endsAt: null,
    examDate: toNonEmptyString(item.Date),
    publishedAt: toNonEmptyString(item.publishedAt),
    submittedAt: toNonEmptyString(item.createdAt),
    rankingGeneratedAt: null,
    centralRankingUpdated: toNonEmptyString(item.centralRankingUpdated),
    uploadedBy: uploadLabel || null,
    uploadedByEmail: uploadEmail,
    uploadedByBranch: uploadBranch,
    publishedBy: publishLabel || null,
    publishedByEmail: pubEmail,
    publishedByBranch: pubBranch,
    hasOMR: Boolean(item.hasOMR ?? (omrImageUrl || processedImageUrl)),
    omrImageUrl,
    processedImageUrl,
  };
}

function collectExtraPrimitiveFields(
  source: Record<string, unknown> | null,
  skipKeys: Set<string>,
  prefix: string,
  out: Array<{ label: string; value: string }>,
): void {
  if (!source) return;
  for (const [k, v] of Object.entries(source)) {
    if (skipKeys.has(k)) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      const str = String(v).trim();
      if (str !== '') {
        out.push({ label: prefix ? `${prefix}.${k}` : k, value: str });
      }
    }
  }
}

function buildStudentProfile(
  roll: string,
  basicInfo: Record<string, unknown> | null,
  lmsPayload: Record<string, unknown> | null,
): StudentProfile | null {
  const student =
    lmsPayload?.student && typeof lmsPayload.student === 'object'
      ? (lmsPayload.student as Record<string, unknown>)
      : null;
  const admission =
    lmsPayload?.admission && typeof lmsPayload.admission === 'object'
      ? (lmsPayload.admission as Record<string, unknown>)
      : null;

  if (!basicInfo && !student && !admission) {
    return null;
  }

  const selectedCourse =
    admission?.selectedCourse && typeof admission.selectedCourse === 'object'
      ? (admission.selectedCourse as Record<string, unknown>)
      : null;
  const selectedBranch =
    admission?.selectedBranch && typeof admission.selectedBranch === 'object'
      ? (admission.selectedBranch as Record<string, unknown>)
      : null;

  const extraFields: Array<{ label: string; value: string }> = [];
  collectExtraPrimitiveFields(
    basicInfo,
    new Set([
      'Name',
      'Roll',
      'Batch',
      'College',
      'SSC',
      'HSC',
      'Attempt',
      'Mobile',
      'Mobile2',
      'Branch',
      'Session',
      'SID',
    ]),
    '',
    extraFields,
  );
  collectExtraPrimitiveFields(
    student,
    new Set(['_id', 'name', 'sid', 'username']),
    'Student',
    extraFields,
  );
  collectExtraPrimitiveFields(
    admission,
    new Set(['_id', 'program_code', 'session', 'status', 'selectedCourse', 'selectedBranch']),
    'Admission',
    extraFields,
  );

  return {
    name: toNonEmptyString(basicInfo?.Name) || toNonEmptyString(student?.name),
    roll: toNonEmptyString(basicInfo?.Roll) || roll,
    programCode: toNonEmptyString(admission?.program_code),
    batch: toNonEmptyString(basicInfo?.Batch),
    sid: toNonEmptyString(student?.sid) || toNonEmptyString(basicInfo?.SID),
    username: toNonEmptyString(student?.username),
    studentId: toNonEmptyString(student?._id),
    admissionId: toNonEmptyString(admission?._id),
    college: toNonEmptyString(basicInfo?.College),
    branch: toNonEmptyString(selectedBranch?.name) || toNonEmptyString(basicInfo?.Branch),
    branchId: toNonEmptyString(selectedBranch?._id),
    session: toNonEmptyString(admission?.session) || toNonEmptyString(basicInfo?.Session),
    courseName: toNonEmptyString(selectedCourse?.name),
    courseId: toNonEmptyString(selectedCourse?._id),
    admissionStatus: toNonEmptyString(admission?.status),
    ssc:
      basicInfo?.SSC !== undefined && basicInfo?.SSC !== null
        ? (basicInfo.SSC as number | string)
        : null,
    hsc:
      basicInfo?.HSC !== undefined && basicInfo?.HSC !== null
        ? (basicInfo.HSC as number | string)
        : null,
    attempt:
      basicInfo?.Attempt !== undefined && basicInfo?.Attempt !== null
        ? (basicInfo.Attempt as number | string)
        : null,
    studentMobile: toNonEmptyString(basicInfo?.Mobile),
    studentMobile2: toNonEmptyString(basicInfo?.Mobile2),
    extraFields,
  };
}

export async function verifyMasterPasswordWithRetina(
  candidateMasterPassword: string,
): Promise<{ valid: boolean; reachable: boolean; message?: string }> {
  const baseUrl = getRetinaApiBaseUrl();
  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/result-access`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programmeCode: '280528',
          mobile: candidateMasterPassword.trim(),
        }),
      },
      12000,
    );
    const body = await safeParseJson(res);
    if (res.status === 429) {
      return {
        valid: false,
        reachable: true,
        message: 'Retina API rate limit reached. Please try again in a moment.',
      };
    }
    const teacherAccess = Boolean(
      res.ok &&
        body &&
        typeof body === 'object' &&
        'teacherAccess' in body &&
        (body as { teacherAccess?: unknown }).teacherAccess,
    );
    return {
      valid: teacherAccess,
      reachable: true,
      message: teacherAccess ? undefined : 'Invalid Retina master password.',
    };
  } catch (err) {
    return {
      valid: false,
      reachable: false,
      message:
        err instanceof Error
          ? err.message
          : 'Unable to reach Retina API to verify master password.',
    };
  }
}

export async function searchStudentResults(
  rawRoll: unknown,
  rawPage = 1,
): Promise<RetinaSearchResult> {
  const roll = validateRollNumber(rawRoll);
  const page = Number.isInteger(Number(rawPage)) && Number(rawPage) > 0 ? Number(rawPage) : 1;

  const masterPass = resolveRetinaMasterPassword();
  if (!masterPass.value) {
    throw new RetinaApiError(
      'Retina master password is not configured. Sign in with your master password or set it in API Settings.',
      412,
      'MISSING_MASTER_PASSWORD',
    );
  }

  const baseUrl = getRetinaApiBaseUrl();
  const warnings: string[] = [];

  const basicParams = new URLSearchParams({ Roll: roll, Mobile: masterPass.value });
  const resultsParams = new URLSearchParams({ Roll: roll, Mobile: masterPass.value });

  const [basicSettled, directSettled, accessSettled] = await Promise.allSettled([
    fetchWithTimeout(`${baseUrl}/basic-info?${basicParams.toString()}`, { method: 'GET' }),
    fetchWithTimeout(`${baseUrl}/results?${resultsParams.toString()}`, { method: 'GET' }),
    fetchWithTimeout(`${baseUrl}/result-access`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ programmeCode: roll, mobile: masterPass.value }),
    }),
  ]);

  const basicRes = basicSettled.status === 'fulfilled' ? basicSettled.value : null;
  const directRes = directSettled.status === 'fulfilled' ? directSettled.value : null;
  const accessRes = accessSettled.status === 'fulfilled' ? accessSettled.value : null;

  if (!basicRes && !directRes && !accessRes) {
    const firstErr =
      basicSettled.status === 'rejected'
        ? basicSettled.reason
        : new RetinaApiError('Unable to reach Retina API.', 502, 'NETWORK_ERROR');
    throw firstErr instanceof RetinaApiError
      ? firstErr
      : new RetinaApiError('Unable to reach Retina API.', 502, 'NETWORK_ERROR');
  }

  const [basicBody, directBody, accessBody] = await Promise.all([
    basicRes ? safeParseJson(basicRes) : Promise.resolve(null),
    directRes ? safeParseJson(directRes) : Promise.resolve(null),
    accessRes ? safeParseJson(accessRes) : Promise.resolve(null),
  ]);

  const teacherAccess = Boolean(
    accessRes?.ok &&
      accessBody &&
      typeof accessBody === 'object' &&
      'teacherAccess' in accessBody &&
      (accessBody as { teacherAccess?: unknown }).teacherAccess,
  );

  let lmsPayload: Record<string, unknown> | null = null;
  if (teacherAccess) {
    try {
      const lmsRes = await fetchWithTimeout(`${baseUrl}/lms/teacher-results`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programmeCode: roll,
          teacherCode: masterPass.value,
          page,
        }),
      });
      const parsedLms = await safeParseJson(lmsRes);
      if (lmsRes.ok && parsedLms && typeof parsedLms === 'object' && !Array.isArray(parsedLms)) {
        lmsPayload = parsedLms as Record<string, unknown>;
      } else if (!lmsRes.ok) {
        if (lmsRes.status === 429) {
          throw mapRetinaFailure(lmsRes.status, parsedLms, 'LMS results');
        }
        warnings.push(mapRetinaFailure(lmsRes.status, parsedLms, 'LMS results').message);
      }
    } catch (err) {
      if (err instanceof RetinaApiError && err.code === 'RATE_LIMITED') {
        throw err;
      }
      warnings.push(
        err instanceof Error ? err.message : 'LMS results could not be loaded for this student.',
      );
    }
  }

  const basicOk = Boolean(
    basicRes?.ok &&
      basicBody &&
      typeof basicBody === 'object' &&
      !Array.isArray(basicBody) &&
      !('message' in basicBody && !('Name' in basicBody) && !('Roll' in basicBody)),
  );

  if (!basicOk && !lmsPayload && !directRes?.ok) {
    if (basicRes && basicRes.status !== 200) {
      throw mapRetinaFailure(basicRes.status, basicBody, 'Retina lookup failed');
    }
    if (directRes && directRes.status !== 200) {
      throw mapRetinaFailure(directRes.status, directBody, 'Retina lookup failed');
    }
    throw new RetinaApiError('Student record not found for this Roll Number.', 404, 'NOT_FOUND');
  }

  const basicInfoObj = basicOk ? (basicBody as Record<string, unknown>) : null;
  const profile = buildStudentProfile(roll, basicInfoObj, lmsPayload);

  const lmsDataRaw =
    lmsPayload && Array.isArray(lmsPayload.data)
      ? lmsPayload.data.filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
        )
      : [];
  const lmsResults = lmsDataRaw.map((item, idx) => normalizeLmsExam(item, idx));

  let directResults: NormalizedExamRecord[] = [];
  if (directRes?.ok && Array.isArray(directBody)) {
    directResults = directBody
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((item, idx) => normalizeDirectExam(item, idx));
  } else if (
    directRes?.ok &&
    directBody &&
    typeof directBody === 'object' &&
    Array.isArray((directBody as { data?: unknown }).data)
  ) {
    directResults = (directBody as { data: unknown[] }).data
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .map((item, idx) => normalizeDirectExam(item, idx));
  }

  let pagination: PaginationMeta | null = null;
  if (lmsPayload && typeof lmsPayload.current_page === 'number') {
    const rawLinks = Array.isArray(lmsPayload.links) ? lmsPayload.links : [];
    pagination = {
      current_page: Number(lmsPayload.current_page),
      per_page: Number(lmsPayload.per_page || lmsResults.length || 10),
      total: Number(lmsPayload.total ?? lmsResults.length),
      last_page: Number(lmsPayload.last_page || 1),
      from: toFiniteNumber(lmsPayload.from),
      to: toFiniteNumber(lmsPayload.to),
      links: rawLinks.map((lnk) => {
        const l = asRecord(lnk);
        const url = toNonEmptyString(l.url);
        return {
          url,
          label: String(l.label ?? ''),
          active: Boolean(l.active),
          page: extractPageNumber(url),
        };
      }),
    };
  }

  if (!profile && lmsResults.length === 0 && directResults.length === 0) {
    throw new RetinaApiError(
      'No student profile or exam records were returned for this Roll Number.',
      404,
      'NOT_FOUND',
    );
  }

  return {
    roll,
    teacherAccess,
    profile,
    lmsResults,
    directResults,
    pagination,
    warnings,
  };
}

export async function testRetinaConnection(sampleRoll = '280528'): Promise<{
  ok: boolean;
  baseUrl: string;
  teacherAccess: boolean;
  latencyMs: number;
  message: string;
}> {
  const baseUrl = getRetinaApiBaseUrl();
  const masterPass = resolveRetinaMasterPassword();
  if (!masterPass.value) {
    return {
      ok: false,
      baseUrl,
      teacherAccess: false,
      latencyMs: 0,
      message: 'Master password is not configured yet.',
    };
  }

  const roll = /^\d{4,20}$/.test(sampleRoll.trim()) ? sampleRoll.trim() : '280528';
  const started = Date.now();
  const params = new URLSearchParams({ Roll: roll, Mobile: masterPass.value });

  try {
    const [accessRes, basicRes] = await Promise.all([
      fetchWithTimeout(`${baseUrl}/result-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programmeCode: roll, mobile: masterPass.value }),
      }),
      fetchWithTimeout(`${baseUrl}/basic-info?${params.toString()}`, { method: 'GET' }),
    ]);

    const latencyMs = Date.now() - started;
    const accessBody = await safeParseJson(accessRes);
    const basicBody = await safeParseJson(basicRes);

    const teacherAccess = Boolean(
      accessRes.ok &&
        accessBody &&
        typeof accessBody === 'object' &&
        (accessBody as { teacherAccess?: unknown }).teacherAccess,
    );

    if (accessRes.status === 429 || basicRes.status === 429) {
      return {
        ok: false,
        baseUrl,
        teacherAccess,
        latencyMs,
        message: 'Connected to Retina API, but rate limit was reached.',
      };
    }

    if (basicRes.ok && teacherAccess) {
      return {
        ok: true,
        baseUrl,
        teacherAccess: true,
        latencyMs,
        message: 'Connected to Retina API and verified master password teacher access.',
      };
    }

    if (accessRes.ok && !teacherAccess) {
      return {
        ok: false,
        baseUrl,
        teacherAccess: false,
        latencyMs,
        message:
          'API is reachable, but the configured master password did not grant teacher access for this check.',
      };
    }

    const errMsg =
      basicBody && typeof basicBody === 'object' && 'message' in basicBody
        ? String((basicBody as { message?: unknown }).message)
        : `HTTP ${basicRes.status}`;

    return {
      ok: false,
      baseUrl,
      teacherAccess,
      latencyMs,
      message: `API responded with: ${errMsg}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    return {
      ok: false,
      baseUrl,
      teacherAccess: false,
      latencyMs,
      message: err instanceof Error ? err.message : 'Unable to connect to Retina API.',
    };
  }
}

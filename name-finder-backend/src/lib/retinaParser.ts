export type RetinaErrorCode =
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'MISSING_NAME'
  | 'UNEXPECTED_RESPONSE'
  | 'UPSTREAM_ERROR';

export type RetinaParseResult =
  | {
      ok: true;
      student: {
        roll: string;
        name: string;
      };
    }
  | {
      ok: false;
      httpStatus: number;
      code: RetinaErrorCode;
      message: string;
    };

function extractRecord(payload: unknown): Record<string, unknown> | null {
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return null;
    }
    const first = payload[0];
    return typeof first === 'object' && first !== null
      ? (first as Record<string, unknown>)
      : null;
  }

  if (typeof payload !== 'object' || payload === null) {
    return null;
  }

  const obj = payload as Record<string, unknown>;
  if (
    'data' in obj &&
    typeof obj.data === 'object' &&
    obj.data !== null &&
    !Array.isArray(obj.data)
  ) {
    return obj.data as Record<string, unknown>;
  }

  return obj;
}

function getMessageHint(record: Record<string, unknown> | null): string {
  if (!record) return '';
  const msg = record.message ?? record.error ?? record.msg ?? '';
  return typeof msg === 'string' ? msg.trim() : '';
}

/**
 * Parses and sanitizes the /basic-info response.
 * Strictly extracts ONLY the student's Name and returns it alongside the requested roll.
 */
export function parseRetinaResponse(
  upstreamStatus: number,
  payload: unknown,
  requestedRoll: string,
): RetinaParseResult {
  if (upstreamStatus === 401 || upstreamStatus === 403) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'UNAUTHORIZED',
      message: 'Request was temporarily rejected. Cooling down before retrying.',
    };
  }

  if (upstreamStatus === 404) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'NOT_FOUND',
      message: `No student found for roll number ${requestedRoll}.`,
    };
  }

  if (upstreamStatus === 429) {
    return {
      ok: false,
      httpStatus: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests. Waiting 30 seconds before continuing.',
    };
  }

  if (upstreamStatus >= 500) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Service is temporarily busy. Waiting before retrying.',
    };
  }

  if (upstreamStatus < 200 || upstreamStatus >= 300) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'UNEXPECTED_RESPONSE',
      message: 'Unexpected response received while searching.',
    };
  }

  if (payload === null || payload === undefined) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'NOT_FOUND',
      message: `No student found for roll number ${requestedRoll}.`,
    };
  }

  if (Array.isArray(payload) && payload.length === 0) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'NOT_FOUND',
      message: `No student found for roll number ${requestedRoll}.`,
    };
  }

  const topObj =
    typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;

  const record = extractRecord(payload);
  if (!record) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'UNEXPECTED_RESPONSE',
      message: 'Unexpected response format received.',
    };
  }

  const hint = getMessageHint(topObj) || getMessageHint(record);
  const lowerHint = hint.toLowerCase();

  if (
    lowerHint.includes('unauthorized') ||
    lowerHint.includes('invalid mobile') ||
    lowerHint.includes('invalid password') ||
    lowerHint.includes('wrong mobile')
  ) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'UNAUTHORIZED',
      message: 'Request was temporarily rejected. Cooling down before retrying.',
    };
  }

  if (
    lowerHint.includes('not found') ||
    lowerHint.includes('no student') ||
    lowerHint.includes('no record') ||
    lowerHint.includes('does not exist') ||
    topObj?.status === false ||
    topObj?.success === false
  ) {
    return {
      ok: false,
      httpStatus: 404,
      code: 'NOT_FOUND',
      message: `No student found for roll number ${requestedRoll}.`,
    };
  }

  const rawName = record.Name;
  if (typeof rawName !== 'string' || rawName.trim().length === 0) {
    if (Object.keys(record).length === 0) {
      return {
        ok: false,
        httpStatus: 404,
        code: 'NOT_FOUND',
        message: `No student found for roll number ${requestedRoll}.`,
      };
    }

    return {
      ok: false,
      httpStatus: 502,
      code: 'MISSING_NAME',
      message: 'Student name was missing for this roll number.',
    };
  }

  const cleanName = rawName.trim().replace(/\s+/g, ' ');
  return {
    ok: true,
    student: {
      roll: requestedRoll,
      name: cleanName,
    },
  };
}

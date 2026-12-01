export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export const MAX_ROLL_RANGE = 50000;

/**
 * Validates and normalizes a student roll number.
 * Accepts numeric digits (1 to 20 digits) after trimming surrounding whitespace.
 */
export function validateRollNumber(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Roll number is required.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a student roll number.' };
  }

  if (!/^\d{1,20}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Invalid roll number. Use digits only.',
    };
  }

  return { ok: true, value: trimmed };
}

export interface ValidatedRollRangeMeta {
  startRoll: string;
  endRoll: string;
  count: number;
}

export interface ValidatedRollRange {
  startRoll: string;
  endRoll: string;
  rolls: string[];
}

/**
 * Validates a roll range without allocating the full array of roll strings.
 * Ideal for instant UI validation and count previews on ranges up to 50,000.
 */
export function validateRollRangeMeta(
  startRaw: unknown,
  endRaw: unknown,
  maxRange: number = MAX_ROLL_RANGE,
): ValidationResult<ValidatedRollRangeMeta> {
  let effectiveStart = startRaw;
  let effectiveEnd = endRaw;

  if (
    typeof startRaw === 'string' &&
    (typeof endRaw !== 'string' || endRaw.trim().length === 0)
  ) {
    const hyphenMatch = startRaw.trim().match(/^(\d{1,20})\s*[-–to]+\s*(\d{1,20})$/i);
    if (hyphenMatch) {
      effectiveStart = hyphenMatch[1];
      effectiveEnd = hyphenMatch[2];
    }
  }

  const startCheck = validateRollNumber(effectiveStart);
  if (!startCheck.ok) {
    return {
      ok: false,
      error:
        typeof effectiveStart === 'string' && !effectiveStart.trim()
          ? 'Please enter the starting roll number.'
          : `Start roll: ${startCheck.error}`,
    };
  }

  const endStr = typeof effectiveEnd === 'string' ? effectiveEnd.trim() : '';
  const endCheck =
    endStr.length === 0 ? startCheck : validateRollNumber(endStr);

  if (!endCheck.ok) {
    return { ok: false, error: `End roll: ${endCheck.error}` };
  }

  const startNum = BigInt(startCheck.value);
  const endNum = BigInt(endCheck.value);

  if (endNum < startNum) {
    return {
      ok: false,
      error: 'Ending roll number must be greater than or equal to starting roll.',
    };
  }

  const countBig = endNum - startNum + 1n;
  if (countBig > BigInt(maxRange)) {
    return {
      ok: false,
      error: `Range is too large (${countBig.toLocaleString()} rolls). Maximum ${maxRange.toLocaleString()} rolls per search.`,
    };
  }

  return {
    ok: true,
    value: {
      startRoll: startCheck.value,
      endRoll: endCheck.value,
      count: Number(countBig),
    },
  };
}

/**
 * Validates a roll range (startRoll .. endRoll) and expands it into an ordered list of roll strings.
 * Also supports hyphenated range strings like "612411-612527" passed in startRaw when endRaw is blank.
 * If endRaw is empty/blank and startRaw is a single roll, treats the range as a single roll.
 */
export function validateRollRange(
  startRaw: unknown,
  endRaw: unknown,
  maxRange: number = MAX_ROLL_RANGE,
): ValidationResult<ValidatedRollRange> {
  const metaCheck = validateRollRangeMeta(startRaw, endRaw, maxRange);
  if (!metaCheck.ok) {
    return metaCheck;
  }

  const { startRoll, endRoll, count } = metaCheck.value;
  const startNum = BigInt(startRoll);
  const preservePad =
    startRoll.startsWith('0') && startRoll.length === endRoll.length
      ? startRoll.length
      : 0;

  const rolls: string[] = [];
  for (let i = 0; i < count; i++) {
    const val = (startNum + BigInt(i)).toString();
    rolls.push(preservePad > 0 ? val.padStart(preservePad, '0') : val);
  }

  return {
    ok: true,
    value: {
      startRoll: rolls[0],
      endRoll: rolls[rolls.length - 1],
      rolls,
    },
  };
}

/**
 * Validates the Retina master password entered on login.
 */
export function validateMasterPassword(raw: unknown): ValidationResult<string> {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'Password is required.' };
  }

  const trimmed = raw.trim();
  if (trimmed.length > 256) {
    return { ok: false, error: 'Password is too long.' };
  }

  return { ok: true, value: trimmed };
}

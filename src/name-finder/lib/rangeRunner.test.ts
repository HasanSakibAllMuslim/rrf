import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATCH_INTERVAL_MS,
  BATCH_SIZE,
  computeBatchWaitMs,
  filterFoundStudents,
  filterRangeEntries,
  isMissingStudentCode,
  isRetryableRejection,
  MAX_CONSECUTIVE_REJECTIONS,
  mergeFoundStudent,
  mergeRangeEntries,
  REJECTION_COOLDOWN_MS,
} from './rangeRunner.ts';

test('pacing constants enforce 10 students per second and 30s cooldown on rejection', () => {
  assert.equal(BATCH_SIZE, 10);
  assert.equal(BATCH_INTERVAL_MS, 1000);
  assert.equal(REJECTION_COOLDOWN_MS, 30000);
  assert.equal(MAX_CONSECUTIVE_REJECTIONS, 3);
});

test('computeBatchWaitMs enforces minimum 1000ms cadence per 10-roll batch', () => {
  assert.equal(computeBatchWaitMs(250, 1000), 750);
  assert.equal(computeBatchWaitMs(1000, 1000), 0);
  assert.equal(computeBatchWaitMs(1400, 1000), 0);
  assert.equal(computeBatchWaitMs(0, 1000), 1000);
});

test('isMissingStudentCode identifies missing student responses to skip', () => {
  assert.equal(isMissingStudentCode('NOT_FOUND'), true);
  assert.equal(isMissingStudentCode('MISSING_NAME'), true);
  assert.equal(isMissingStudentCode('UNAUTHORIZED'), false);
  assert.equal(isMissingStudentCode('RATE_LIMITED'), false);
  assert.equal(isMissingStudentCode('NETWORK_ERROR'), false);
});

test('isRetryableRejection classifies transient/rejection codes vs definitive codes', () => {
  assert.equal(isRetryableRejection('UNAUTHORIZED'), true);
  assert.equal(isRetryableRejection('RATE_LIMITED'), true);
  assert.equal(isRetryableRejection('UPSTREAM_ERROR'), true);
  assert.equal(isRetryableRejection('TIMEOUT'), true);
  assert.equal(isRetryableRejection('NETWORK_ERROR'), true);

  assert.equal(isRetryableRejection('NOT_FOUND'), false);
  assert.equal(isRetryableRejection('INVALID_ROLL'), false);
  assert.equal(isRetryableRejection('AUTH_REQUIRED'), false);
});

test('mergeFoundStudent and mergeRangeEntries deduplicate by roll and keep numeric order', () => {
  const step1 = mergeFoundStudent([], { roll: '612413', name: 'Mohibullah' });
  const step2 = mergeFoundStudent(step1, { roll: '612411', name: 'Tonmoy' });
  const step3 = mergeFoundStudent(step2, { roll: '612411', name: 'Jahidul Islam Tonmoy' });

  assert.deepEqual(step3, [
    { roll: '612411', name: 'Jahidul Islam Tonmoy' },
    { roll: '612413', name: 'Mohibullah' },
  ]);

  const mergedEntries = mergeRangeEntries(
    [{ roll: '612413', status: 'not_found' }],
    [
      { roll: '612411', status: 'found', name: 'Jahidul Islam Tonmoy' },
      { roll: '612413', status: 'found', name: 'S.M Mohibullah' },
    ],
  );
  assert.deepEqual(mergedEntries, [
    { roll: '612411', status: 'found', name: 'Jahidul Islam Tonmoy' },
    { roll: '612413', status: 'found', name: 'S.M Mohibullah' },
  ]);
});

test('filterFoundStudents matches partial names, multi-word fragments, and roll numbers case-insensitively', () => {
  const sample = [
    { roll: '612411', name: 'Jahidul Islam Tonmoy' },
    { roll: '612412', name: 'Mir.Ahad Uz Zaman Mitul' },
    { roll: '280528', name: 'Shuaib Ahmed Shafin' },
  ];

  assert.equal(filterFoundStudents(sample, '').length, 3);
  assert.equal(filterFoundStudents(sample, '   ').length, 3);

  assert.deepEqual(
    filterFoundStudents(sample, 'tonm').map((s) => s.roll),
    ['612411'],
  );

  assert.deepEqual(
    filterFoundStudents(sample, 'shuaib shafin').map((s) => s.roll),
    ['280528'],
  );

  assert.deepEqual(
    filterFoundStudents(sample, '612412').map((s) => s.name),
    ['Mir.Ahad Uz Zaman Mitul'],
  );

  assert.deepEqual(filterFoundStudents(sample, 'nonexistent'), []);
});

test('filterRangeEntries filters checked entries by name fragment or roll', () => {
  const entries = [
    { roll: '612411', status: 'found' as const, name: 'Jahidul Islam Tonmoy' },
    { roll: '612412', status: 'not_found' as const },
  ];

  assert.deepEqual(filterRangeEntries(entries, 'jahid').length, 1);
  assert.deepEqual(filterRangeEntries(entries, '612412').length, 1);
});

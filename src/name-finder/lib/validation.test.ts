import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROLL_RANGE,
  validateMasterPassword,
  validateRollNumber,
  validateRollRange,
  validateRollRangeMeta,
} from './validation.ts';

test('validateRollNumber accepts valid numeric rolls and trims whitespace', () => {
  assert.deepEqual(validateRollNumber('280528'), { ok: true, value: '280528' });
  assert.deepEqual(validateRollNumber('  280528  '), { ok: true, value: '280528' });
  assert.deepEqual(validateRollNumber('00123'), { ok: true, value: '00123' });
});

test('validateRollNumber rejects empty, non-string, or non-numeric inputs', () => {
  assert.equal(validateRollNumber('').ok, false);
  assert.equal(validateRollNumber('   ').ok, false);
  assert.equal(validateRollNumber(null).ok, false);
  assert.equal(validateRollNumber('280528abc').ok, false);
});

test('validateRollRange expands inclusive ranges, hyphenated inputs, and 117-roll range 612411-612527', () => {
  const single = validateRollRange('280528', '');
  assert.deepEqual(single, {
    ok: true,
    value: {
      startRoll: '280528',
      endRoll: '280528',
      rolls: ['280528'],
    },
  });

  const hyphenated = validateRollRange('612411-612527', '');
  assert.equal(hyphenated.ok, true);
  if (hyphenated.ok) {
    assert.equal(hyphenated.value.startRoll, '612411');
    assert.equal(hyphenated.value.endRoll, '612527');
    assert.equal(hyphenated.value.rolls.length, 117);
  }

  const padded = validateRollRange('0099', '0101');
  assert.deepEqual(padded, {
    ok: true,
    value: {
      startRoll: '0099',
      endRoll: '0101',
      rolls: ['0099', '0100', '0101'],
    },
  });
});

test('validateRollRange and validateRollRangeMeta support up to 50,000 rolls and reject reversed or oversized ranges', () => {
  assert.equal(MAX_ROLL_RANGE, 50000);
  const largeMeta = validateRollRangeMeta('100001', '150000');
  assert.deepEqual(largeMeta, {
    ok: true,
    value: { startRoll: '100001', endRoll: '150000', count: 50000 },
  });
  assert.equal(validateRollRangeMeta('100001', '150001').ok, false);
  assert.equal(validateRollRange('280530', '280520').ok, false);
  assert.equal(validateRollRange('280500', '281100', 500).ok, false);
  assert.equal(validateRollRange('', '280520').ok, false);
});

test('validateMasterPassword accepts standard master passwords like 6-digit codes', () => {
  assert.equal(validateMasterPassword('').ok, false);
  assert.equal(validateMasterPassword('   ').ok, false);
  assert.deepEqual(validateMasterPassword(' 999666 '), {
    ok: true,
    value: '999666',
  });
});

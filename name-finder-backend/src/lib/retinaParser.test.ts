import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRetinaResponse } from './retinaParser.ts';

test('parseRetinaResponse extracts ONLY Name and Roll and strips personal fields', () => {
  const result = parseRetinaResponse(
    200,
    {
      Name: '  Shuaib Ahmed   Shafin ',
      Roll: '280528',
      Batch: 'DMC-24',
      College: 'Dhaka College',
      Mobile: '01700000000',
    },
    '280528',
  );

  assert.deepEqual(result, {
    ok: true,
    student: {
      roll: '280528',
      name: 'Shuaib Ahmed Shafin',
    },
  });
});

test('parseRetinaResponse handles wrapped data objects and arrays cleanly', () => {
  const wrapped = parseRetinaResponse(
    200,
    { data: { Name: 'Amina Rahman', Mobile: '01800000000' } },
    '100200',
  );
  assert.deepEqual(wrapped, {
    ok: true,
    student: { roll: '100200', name: 'Amina Rahman' },
  });

  const arrayed = parseRetinaResponse(
    200,
    [{ Name: 'Tariq Hasan', College: 'Notre Dame' }],
    '300400',
  );
  assert.deepEqual(arrayed, {
    ok: true,
    student: { roll: '300400', name: 'Tariq Hasan' },
  });
});

test('parseRetinaResponse returns MISSING_NAME when Name is absent in 200 payload', () => {
  const result = parseRetinaResponse(
    200,
    { Roll: '280528', Batch: 'DMC-24' },
    '280528',
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.code, 'MISSING_NAME');
  }
});

test('parseRetinaResponse classifies 401/403, 404, 429, 500, and not-found messages without exposing API jargon', () => {
  const unauthorized = parseRetinaResponse(401, { message: 'Unauthorized' }, '280528');
  assert.equal(unauthorized.ok, false);
  if (!unauthorized.ok) {
    assert.equal(unauthorized.code, 'UNAUTHORIZED');
    assert.equal(unauthorized.message.toLowerCase().includes('api'), false);
  }

  const notFound = parseRetinaResponse(404, { message: 'Not found' }, '999999');
  assert.equal(notFound.ok, false);
  if (!notFound.ok) assert.equal(notFound.code, 'NOT_FOUND');

  const softNotFound = parseRetinaResponse(200, { status: false, message: 'Student not found' }, '999999');
  assert.equal(softNotFound.ok, false);
  if (!softNotFound.ok) assert.equal(softNotFound.code, 'NOT_FOUND');

  const rateLimited = parseRetinaResponse(429, {}, '280528');
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) assert.equal(rateLimited.code, 'RATE_LIMITED');

  const serverErr = parseRetinaResponse(503, {}, '280528');
  assert.equal(serverErr.ok, false);
  if (!serverErr.ok) assert.equal(serverErr.code, 'UPSTREAM_ERROR');
});

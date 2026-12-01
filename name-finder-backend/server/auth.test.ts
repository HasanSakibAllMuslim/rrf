import test from 'node:test';
import assert from 'node:assert/strict';
import {
  constantTimeMatch,
  createSessionToken,
  hashPassword,
  parseCookies,
  parseVerifiedSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth.ts';

test('constantTimeMatch compares strings safely without length leakage', () => {
  assert.equal(constantTimeMatch('999666', '999666'), true);
  assert.equal(constantTimeMatch('999666', '999667'), false);
  assert.equal(constantTimeMatch('999666', '999'), false);
});

test('scrypt password hashing and verification works and rejects wrong passwords', async () => {
  const hash = await hashPassword('RetinaAdmin#2026');
  assert.ok(hash.startsWith('scrypt:'));
  assert.equal(await verifyPassword('RetinaAdmin#2026', hash), true);
  assert.equal(await verifyPassword('WrongPassword', hash), false);
  assert.equal(await verifyPassword('RetinaAdmin#2026', 'invalid-hash'), false);
});

test('HMAC session tokens verify valid tokens, extract sid, and reject tampered or expired ones', () => {
  const secret = 'test-session-secret-32-bytes-minimum';
  const now = 1_700_000_000_000;
  const token = createSessionToken(secret, 3600, now, 'session-abc');

  assert.equal(verifySessionToken(token, secret, now + 1000), true);
  const claims = parseVerifiedSessionToken(token, secret, now + 1000);
  assert.equal(claims?.sid, 'session-abc');
  assert.equal(verifySessionToken(token, 'wrong-secret', now + 1000), false);
  assert.equal(verifySessionToken(token, secret, now + 3601 * 1000), false);

  const [payload, sig] = token.split('.');
  const tampered = `${payload}.${sig.slice(0, -1)}X`;
  assert.equal(verifySessionToken(tampered, secret, now + 1000), false);
});

test('parseCookies decodes Cookie headers cleanly', () => {
  assert.deepEqual(parseCookies('foo=bar; retina_session=abc.123; empty='), {
    foo: 'bar',
    retina_session: 'abc.123',
    empty: '',
  });
  assert.deepEqual(parseCookies(undefined), {});
});

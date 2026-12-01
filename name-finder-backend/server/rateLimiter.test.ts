import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from './rateLimiter.ts';

test('SlidingWindowRateLimiter enforces maxRequests within window and resets after expiry', () => {
  const limiter = new SlidingWindowRateLimiter(3, 60_000);
  const t0 = 1_000_000;

  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 1000).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 2000).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 57);

  // Different IP is unaffected
  assert.equal(limiter.check('5.6.7.8', t0 + 3000).allowed, true);

  // After window passes, requests are allowed again
  assert.equal(limiter.check('1.2.3.4', t0 + 61_000).allowed, true);
});

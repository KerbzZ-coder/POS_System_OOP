import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../server/security/password.js';
import { RateLimiter } from '../server/security/rateLimiter.js';
import { MAX_LOGO_BYTES, sniffImage } from '../server/security/imageValidator.js';
import { csrfOriginCheck, parseCookies } from '../server/security/middleware.js';
import { ForbiddenError, TooManyRequestsError, ValidationError } from '../js/utils/errors.js';

test('scrypt password hashing uses unique salts and verifies accurately', async () => {
  const hash1 = await hashPassword('SariSari#2026!');
  const hash2 = await hashPassword('SariSari#2026!');

  assert.notEqual(hash1, hash2);
  assert.equal(await verifyPassword('SariSari#2026!', hash1), true);
  assert.equal(await verifyPassword('WrongPassword!', hash1), false);
  assert.equal(await verifyPassword('SariSari#2026!', null), false);
  assert.equal(await verifyPassword('SariSari#2026!', 'not-a-valid-hash'), false);
});

test('RateLimiter blocks after maxAttempts, resets on success, and expires after window', () => {
  let clock = 1_000_000;
  const limiter = new RateLimiter({ windowMs: 60_000, maxAttempts: 3, now: () => clock });

  limiter.recordFailure('ip:user');
  limiter.recordFailure('ip:user');
  assert.doesNotThrow(() => limiter.check('ip:user'));

  limiter.recordFailure('ip:user');
  assert.throws(() => limiter.check('ip:user'), (err) => {
    assert.ok(err instanceof TooManyRequestsError);
    assert.equal(err.retryAfterSeconds, 60);
    return true;
  });

  // Advance past the window: should be unblocked.
  clock += 61_000;
  assert.doesNotThrow(() => limiter.check('ip:user'));

  // Reset immediately clears counter.
  limiter.recordFailure('ip:other');
  limiter.recordFailure('ip:other');
  limiter.recordFailure('ip:other');
  limiter.reset('ip:other');
  assert.doesNotThrow(() => limiter.check('ip:other'));
});

test('sniffImage verifies PNG, JPEG, WebP magic bytes and rejects SVG/oversize/fake files', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const oversize = Buffer.concat([png, Buffer.alloc(MAX_LOGO_BYTES)]);

  assert.equal(sniffImage(png), 'image/png');
  assert.equal(sniffImage(jpg), 'image/jpeg');
  assert.equal(sniffImage(webp), 'image/webp');
  assert.throws(() => sniffImage(svg), ValidationError);
  assert.throws(() => sniffImage(Buffer.alloc(0)), ValidationError);
  assert.throws(() => sniffImage(oversize), ValidationError);
});

test('parseCookies and csrfOriginCheck enforce same-origin on state-changing requests', () => {
  assert.deepEqual(parseCookies('pos_session=abc123; theme=dark'), {
    pos_session: 'abc123',
    theme: 'dark',
  });

  const runCsrf = (method, headers) =>
    new Promise((resolve) => {
      const req = {
        method,
        get: (name) => headers[name.toLowerCase()],
      };
      csrfOriginCheck(req, {}, (err) => resolve(err ?? null));
    });

  return Promise.all([
    runCsrf('GET', { host: 'localhost:3000' }).then((err) => assert.equal(err, null)),
    runCsrf('POST', { host: 'localhost:3000', origin: 'http://localhost:3000' }).then((err) => assert.equal(err, null)),
    runCsrf('POST', { host: 'localhost:3000', origin: 'http://evil.example' }).then((err) => assert.ok(err instanceof ForbiddenError)),
    runCsrf('DELETE', { host: 'localhost:3000' }).then((err) => assert.ok(err instanceof ForbiddenError)),
  ]);
});

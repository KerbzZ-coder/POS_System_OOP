// Password hashing and constant-time verification using Node's built-in scrypt.
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const SCRYPT_PARAMS = Object.freeze({ N: 16384, r: 8, p: 1, keylen: 64 });
const SALT_BYTES = 16;

// Pre-computed dummy hash used when a username does not exist, so login takes the same
// amount of time whether the username is registered or not.
const DUMMY_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$' + '00'.repeat(SCRYPT_PARAMS.keylen);

export async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derived = await scryptAsync(password, salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
  });
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const hashToCheck = typeof storedHash === 'string' && storedHash.startsWith('scrypt$')
    ? storedHash
    : DUMMY_HASH;
  const isRealHash = hashToCheck === storedHash;

  const parts = hashToCheck.split('$');
  if (parts.length !== 6) return false;

  const [, nStr, rStr, pStr, saltHex, expectedHex] = parts;
  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length === 0 || expected.length === 0) return false;

  const derived = await scryptAsync(String(password ?? ''), salt, expected.length, { N, r, p });
  if (derived.length !== expected.length) return false;

  const matches = crypto.timingSafeEqual(derived, expected);
  return isRealHash && matches;
}

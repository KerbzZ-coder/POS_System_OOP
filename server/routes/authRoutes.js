// Authentication endpoints: session check, initial/open registration, login, and logout.
import { Router } from 'express';
import { Validator } from '../../js/utils/Validator.js';
import { AuthenticationError, ForbiddenError } from '../../js/utils/errors.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { RateLimiter } from '../security/rateLimiter.js';
import {
  SESSION_TTL_MS,
  clearSessionCookie,
  generateSessionToken,
  getSessionToken,
  hashSessionToken,
  setSessionCookie,
} from '../security/middleware.js';

export function createAuthRoutes(userRepository, sessionRepository) {
  const router = Router();

  const perAccountLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 5 });
  const perIpLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 30 });
  const sessionTtlSeconds = Math.floor(SESSION_TTL_MS / 1000);

  function clientIp(req) {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  async function issueSession(req, res, userId) {
    // Rotate away any previous session cookie so every login/register gets a fresh token.
    const previousToken = getSessionToken(req);
    if (previousToken) {
      await sessionRepository.deleteByTokenHash(hashSessionToken(previousToken));
    }

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    await sessionRepository.create(userId, tokenHash, sessionTtlSeconds);
    setSessionCookie(res, rawToken);
  }

  router.get('/me', async (req, res, next) => {
    try {
      const rawToken = getSessionToken(req);
      let user = null;
      if (rawToken) {
        user = await sessionRepository.findValidUserByTokenHash(hashSessionToken(rawToken));
        if (!user) clearSessionCookie(res);
      }

      const userCount = await userRepository.count();
      const needsSetup = userCount === 0;
      const allowRegistration = String(process.env.ALLOW_REGISTRATION || '').trim().toLowerCase() === 'true';
      const registrationOpen = needsSetup || allowRegistration;

      res.json({
        authenticated: Boolean(user),
        user,
        needsSetup,
        allowRegistration,
        registrationOpen,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/register', async (req, res, next) => {
    const ip = clientIp(req);
    const registerKey = `register:${ip}`;

    try {
      perIpLimiter.check(registerKey);

      const allowWhenUsersExist = String(process.env.ALLOW_REGISTRATION || '').trim().toLowerCase() === 'true';
      // Fail fast before running scrypt if registration is already closed.
      if (!allowWhenUsersExist && (await userRepository.count()) > 0) {
        perIpLimiter.recordFailure(registerKey);
        throw new ForbiddenError('Registration is closed. Enable ALLOW_REGISTRATION in .env to add another account.');
      }

      Validator.registration(req.body);

      const username = req.body.username.trim().toLowerCase();
      const full_name = req.body.full_name.trim();
      const store_name = req.body.store_name.trim();
      const passwordHash = await hashPassword(req.body.password);

      const user = await userRepository.createAccount({
        username,
        passwordHash,
        full_name,
        store_name,
        allowWhenUsersExist,
      });

      perIpLimiter.recordFailure(registerKey); // cap rapid account creation per IP even when open
      await issueSession(req, res, user.id);
      res.status(201).json({ user });
    } catch (error) {
      if (error.name !== 'TooManyRequestsError' && error.name !== 'ForbiddenError') {
        perIpLimiter.recordFailure(registerKey);
      }
      next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const ip = clientIp(req);
      const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

      const ipKey = `login-ip:${ip}`;
      const acctKey = `login:${ip}:${rawUsername}`;

      perIpLimiter.check(ipKey);
      if (rawUsername) perAccountLimiter.check(acctKey);

      if (!rawUsername || !rawPassword) {
        perIpLimiter.recordFailure(ipKey);
        throw new AuthenticationError('Invalid username or password.');
      }

      const record = await userRepository.findByUsername(rawUsername);
      const valid = await verifyPassword(rawPassword, record?.password_hash);

      if (!record || !valid) {
        perIpLimiter.recordFailure(ipKey);
        perAccountLimiter.recordFailure(acctKey);
        throw new AuthenticationError('Invalid username or password.');
      }

      perAccountLimiter.reset(acctKey);
      await sessionRepository.deleteExpired();
      await issueSession(req, res, record.id);

      const user = await userRepository.findPublicById(record.id);
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken = getSessionToken(req);
      if (rawToken) {
        await sessionRepository.deleteByTokenHash(hashSessionToken(rawToken));
      }
      clearSessionCookie(res);
      res.json({ message: 'Logged out.' });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

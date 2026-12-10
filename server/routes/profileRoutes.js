// Profile routes (all protected by requireAuth and scoped strictly to req.user.id).
import express, { Router } from 'express';
import { Validator } from '../../js/utils/Validator.js';
import { NotFoundError, ValidationError } from '../../js/utils/errors.js';
import { hashPassword, verifyPassword } from '../security/password.js';
import { RateLimiter } from '../security/rateLimiter.js';
import { MAX_LOGO_BYTES, sniffImage } from '../security/imageValidator.js';
import {
  SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
  setSessionCookie,
} from '../security/middleware.js';

export function createProfileRoutes(userRepository, sessionRepository) {
  const router = Router();
  const passwordLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 5 });

  // Raw binary parser used only for logo upload (global JSON limit stays at 20 KB).
  const logoRawParser = express.raw({
    type: ['image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'],
    limit: MAX_LOGO_BYTES,
  });

  router.get('/', (req, res) => {
    res.json({ user: req.user });
  });

  router.put('/', async (req, res, next) => {
    try {
      Validator.profile(req.body);
      const user = await userRepository.updateProfile(req.user.id, req.body);
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  router.put('/password', async (req, res, next) => {
    try {
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      const limitKey = `pw:${ip}:${req.user.id}`;
      passwordLimiter.check(limitKey);

      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword) {
        throw new ValidationError('Current password is required.');
      }
      Validator.password(newPassword, req.user.username);

      const storedHash = await userRepository.findPasswordHashById(req.user.id);
      const valid = await verifyPassword(currentPassword, storedHash);
      if (!valid) {
        passwordLimiter.recordFailure(limitKey);
        throw new ValidationError('Current password is incorrect.');
      }

      passwordLimiter.reset(limitKey);
      const newHash = await hashPassword(newPassword);
      await userRepository.updatePassword(req.user.id, newHash);

      // Issue a fresh session token for the current browser and revoke every other session.
      const freshToken = generateSessionToken();
      const freshHash = hashSessionToken(freshToken);
      await sessionRepository.create(req.user.id, freshHash, Math.floor(SESSION_TTL_MS / 1000));
      await sessionRepository.deleteOtherSessions(req.user.id, freshHash);
      setSessionCookie(res, freshToken);

      res.json({ message: 'Password updated. Other sessions have been signed out.' });
    } catch (error) {
      next(error);
    }
  });

  router.put('/logo', logoRawParser, async (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new ValidationError('Please upload a PNG, JPEG, or WebP image (max 512 KB).');
      }
      const detectedMime = sniffImage(req.body);
      const user = await userRepository.updateLogo(req.user.id, req.body, detectedMime);
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/logo', async (req, res, next) => {
    try {
      const user = await userRepository.removeLogo(req.user.id);
      res.json({ user });
    } catch (error) {
      next(error);
    }
  });

  router.get('/logo', async (req, res, next) => {
    try {
      const logo = await userRepository.getLogo(req.user.id);
      if (!logo) throw new NotFoundError('No store logo uploaded.');

      res.setHeader('Content-Type', logo.logo_mime || 'image/png');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(logo.logo_data);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

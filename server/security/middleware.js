// HTTP security headers, CSRF Origin verification, session cookies, and auth middleware.
import crypto from 'node:crypto';
import { AuthenticationError, ForbiddenError } from '../../js/utils/errors.js';

export const SESSION_COOKIE_NAME = 'pos_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function getSessionToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function setSessionCookie(res, rawToken) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${rawToken}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (String(process.env.COOKIE_SECURE || '').trim().toLowerCase() === 'true') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    'Max-Age=0',
  ];
  if (String(process.env.COOKIE_SECURE || '').trim().toLowerCase() === 'true') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// Applies baseline OWASP security headers to every response.
export function securityHeaders(req, res, next) {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (req.path === '/api' || req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

// Defense-in-depth CSRF check: verifies Origin (or Referer) matches Host on state-changing requests.
export function csrfOriginCheck(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) return next();

  const expectedHost = req.get('host');
  const source = req.get('origin') || req.get('referer');

  if (!source) {
    return next(new ForbiddenError('Missing request origin.'));
  }

  try {
    const parsed = new URL(source);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.host !== expectedHost) {
      return next(new ForbiddenError('Invalid request origin.'));
    }
    return next();
  } catch {
    return next(new ForbiddenError('Invalid request origin.'));
  }
}

// Creates Express middleware that verifies the session cookie against MySQL and sets req.user.
export function createRequireAuth(sessionRepository) {
  return async (req, res, next) => {
    try {
      const rawToken = getSessionToken(req);
      if (!rawToken) throw new AuthenticationError();

      const tokenHash = hashSessionToken(rawToken);
      const user = await sessionRepository.findValidUserByTokenHash(tokenHash);
      if (!user) {
        clearSessionCookie(res);
        throw new AuthenticationError('Your session has expired. Please log in again.');
      }

      req.user = user;
      req.sessionTokenHash = tokenHash;
      next();
    } catch (error) {
      next(error);
    }
  };
}

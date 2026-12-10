// Magic-byte image validation for store logos.
// Detects PNG, JPEG, and WebP from file bytes alone (never trusts filename or MIME header).
import { ValidationError } from '../../js/utils/errors.js';

export const MAX_LOGO_BYTES = 512 * 1024; // 512 KB

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function hasPrefix(buf, bytes) {
  if (buf.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buf[i] !== bytes[i]) return false;
  }
  return true;
}

function isWebP(buf) {
  if (buf.length < 12) return false;
  return (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && // RIFF
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50  // WEBP
  );
}

// Returns the verified MIME type ('image/png' | 'image/jpeg' | 'image/webp') or throws ValidationError.
export function sniffImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ValidationError('Please choose an image file to upload.');
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    throw new ValidationError('Logo image must be 512 KB or smaller.');
  }
  if (hasPrefix(buffer, PNG_SIG)) return 'image/png';
  if (hasPrefix(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (isWebP(buffer)) return 'image/webp';

  throw new ValidationError('Logo must be a valid PNG, JPEG, or WebP image (SVG is not allowed).');
}

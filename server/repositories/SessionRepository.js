// SQL operations for server-side login sessions (only SHA-256 token hashes are stored).
import { pool } from '../db.js';
import { toPublicUser } from './UserRepository.js';

export class SessionRepository {
  async create(userId, tokenHash, ttlSeconds) {
    await pool.query(
      `INSERT INTO sessions (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))`,
      [userId, tokenHash, Number(ttlSeconds)],
    );
  }

  async findValidUserByTokenHash(tokenHash) {
    const [rows] = await pool.query(
      `SELECT u.id, u.username, u.full_name, u.store_name, u.email, u.phone,
              (u.logo_data IS NOT NULL) AS has_logo,
              u.logo_updated_at, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash],
    );
    return toPublicUser(rows[0]);
  }

  async deleteByTokenHash(tokenHash) {
    await pool.query('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
  }

  async deleteOtherSessions(userId, keepTokenHash) {
    await pool.query(
      'DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?',
      [userId, keepTokenHash],
    );
  }

  async deleteExpired() {
    await pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
  }
}

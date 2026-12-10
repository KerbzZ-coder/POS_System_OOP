// SQL operations for user accounts, profiles, and store logos.
import { pool } from '../db.js';
import { ForbiddenError, NotFoundError } from '../../js/utils/errors.js';

const PUBLIC_COLUMNS = `
  id, username, full_name, store_name, email, phone,
  (logo_data IS NOT NULL) AS has_logo,
  logo_updated_at, created_at
`;

export function toPublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    store_name: row.store_name,
    email: row.email ?? '',
    phone: row.phone ?? '',
    has_logo: Boolean(row.has_logo),
    logo_updated_at: row.logo_updated_at ? new Date(row.logo_updated_at).toISOString() : null,
    created_at: row.created_at,
  };
}

export class UserRepository {
  async count() {
    const [[row]] = await pool.query('SELECT COUNT(*) AS count FROM users');
    return Number(row?.count ?? 0);
  }

  // Returns full row including password_hash. Only used during login/password verification.
  async findByUsername(username) {
    const [rows] = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE username = ?`,
      [username],
    );
    return rows[0] ?? null;
  }

  async findPasswordHashById(id) {
    const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [id]);
    if (rows.length === 0) throw new NotFoundError('Account not found.');
    return rows[0].password_hash;
  }

  async findPublicById(id) {
    const [rows] = await pool.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [id]);
    if (rows.length === 0) throw new NotFoundError('Account not found.');
    return toPublicUser(rows[0]);
  }

  // Creates an account atomically: if registration is closed, only the very first user may register.
  async createAccount({ username, passwordHash, full_name, store_name, allowWhenUsersExist }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (!allowWhenUsersExist) {
        const [[row]] = await conn.query('SELECT COUNT(*) AS count FROM users FOR UPDATE');
        if (Number(row?.count ?? 0) > 0) {
          throw new ForbiddenError('Registration is closed. Enable ALLOW_REGISTRATION in .env to add another account.');
        }
      }

      const [result] = await conn.query(
        `INSERT INTO users (username, password_hash, full_name, store_name)
         VALUES (?, ?, ?, ?)`,
        [username, passwordHash, full_name, store_name],
      );

      await conn.commit();
      return this.findPublicById(result.insertId);
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }

  async updateProfile(id, { full_name, store_name, email, phone }) {
    const cleanEmail = email ? String(email).trim() : null;
    const cleanPhone = phone ? String(phone).trim() : null;

    const [result] = await pool.query(
      `UPDATE users
       SET full_name = ?, store_name = ?, email = ?, phone = ?
       WHERE id = ?`,
      [String(full_name).trim(), String(store_name).trim(), cleanEmail, cleanPhone, id],
    );
    if (result.affectedRows === 0) throw new NotFoundError('Account not found.');
    return this.findPublicById(id);
  }

  async updatePassword(id, passwordHash) {
    const [result] = await pool.query(
      'UPDATE users SET password_hash = ? WHERE id = ?',
      [passwordHash, id],
    );
    if (result.affectedRows === 0) throw new NotFoundError('Account not found.');
  }

  async updateLogo(id, buffer, mime) {
    const [result] = await pool.query(
      `UPDATE users
       SET logo_data = ?, logo_mime = ?, logo_updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [buffer, mime, id],
    );
    if (result.affectedRows === 0) throw new NotFoundError('Account not found.');
    return this.findPublicById(id);
  }

  async removeLogo(id) {
    const [result] = await pool.query(
      `UPDATE users
       SET logo_data = NULL, logo_mime = NULL, logo_updated_at = NULL
       WHERE id = ?`,
      [id],
    );
    if (result.affectedRows === 0) throw new NotFoundError('Account not found.');
    return this.findPublicById(id);
  }

  async getLogo(id) {
    const [rows] = await pool.query(
      'SELECT logo_data, logo_mime, logo_updated_at FROM users WHERE id = ?',
      [id],
    );
    if (rows.length === 0 || !rows[0].logo_data) return null;
    return rows[0];
  }
}

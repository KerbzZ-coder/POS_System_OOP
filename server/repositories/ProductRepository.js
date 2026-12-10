import { pool } from '../db.js';
import { NotFoundError } from '../../js/utils/errors.js';

// Escapes % and _ so a search for "50%" matches the literal text instead of acting as a wildcard.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export class ProductRepository {
  async search(term = '', category = '') {
    const like = `%${escapeLike(term)}%`;
    const [rows] = await pool.query(
      `SELECT * FROM products
       WHERE (product_name LIKE ? OR sku LIKE ?) AND (? = '' OR category = ?)
       ORDER BY product_name`,
      [like, like, category, category],
    );
    return rows;
  }

  async findById(id) {
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
    if (rows.length === 0) throw new NotFoundError('Product not found!');
    return rows[0];
  }

  async create({ sku, product_name, category, product_type, price, stock }) {
    const [result] = await pool.query(
      `INSERT INTO products (sku, product_name, category, product_type, price, stock)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        String(sku).trim(),
        String(product_name).trim(),
        String(category).trim(),
        product_type,
        Math.round(Number(price) * 100) / 100,
        product_type === 'service' ? 0 : Number(stock),
      ],
    );
    return this.findById(result.insertId);
  }

  async update(id, { sku, product_name, category, product_type, price, stock }) {
    const [result] = await pool.query(
      `UPDATE products
       SET sku = ?, product_name = ?, category = ?, product_type = ?, price = ?, stock = ?
       WHERE id = ?`,
      [
        String(sku).trim(),
        String(product_name).trim(),
        String(category).trim(),
        product_type,
        Math.round(Number(price) * 100) / 100,
        product_type === 'service' ? 0 : Number(stock),
        id,
      ],
    );
    if (result.affectedRows === 0) throw new NotFoundError('Product not found!');
    return this.findById(id);
  }

  async remove(id) {
    const [result] = await pool.query('DELETE FROM products WHERE id = ?', [id]);
    if (result.affectedRows === 0) throw new NotFoundError('Product not found!');
  }
}

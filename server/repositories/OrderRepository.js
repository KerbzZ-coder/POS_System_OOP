// All order SQL and the transactional checkout (prices & stock verified on the server).
import { pool } from '../db.js';
import { ProductFactory } from '../../js/models/ProductFactory.js';
import { InsufficientStockError, NotFoundError, ValidationError } from '../../js/utils/errors.js';

export class OrderRepository {
  async create({ items, amountPaid, userId = null, cashierName = null }) {
    // Merge duplicate products and lock rows in a fixed order to avoid overselling and deadlocks.
    const wanted = new Map();
    for (const { productId, quantity } of items) {
      wanted.set(Number(productId), (wanted.get(Number(productId)) ?? 0) + Number(quantity));
    }
    const ids = [...wanted.keys()].sort((a, b) => a - b);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      let total = 0;
      const lines = [];
      for (const id of ids) {
        const [rows] = await conn.query('SELECT * FROM products WHERE id = ? FOR UPDATE', [id]);
        if (rows.length === 0) throw new NotFoundError(`Product ${id} not found.`);
        const product = ProductFactory.fromRecord(rows[0]); // shared model
        const quantity = wanted.get(id);
        if (!product.isAvailable(quantity)) {
          throw new InsufficientStockError(product.product_name, product.stock);
        }
        const lineTotal = product.calculateTotal(quantity); // polymorphism on the server
        product.reduceStock(quantity);
        total += lineTotal;
        lines.push({ product, quantity, lineTotal });
      }

      total = Math.round(total * 100) / 100;
      const paid = Math.round(Number(amountPaid) * 100) / 100;
      if (paid < total) throw new ValidationError('Payment is less than the total.');
      const change = Math.round((paid - total) * 100) / 100;

      const orderNumber = await this.#nextOrderNumber(conn);
      const [order] = await conn.query(
        'INSERT INTO orders (order_number, user_id, total_price, amount_paid, change_amount) VALUES (?, ?, ?, ?, ?)',
        [orderNumber, userId, total, paid, change],
      );

      for (const { product, quantity, lineTotal } of lines) {
        await conn.query(
          'INSERT INTO order_items (order_id, product_id, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?)',
          [order.insertId, product.id, quantity, product.price, lineTotal],
        );
        if (product.tracksStock) {
          await conn.query('UPDATE products SET stock = ? WHERE id = ?', [product.stock, product.id]);
        }
      }

      await conn.commit();

      return {
        orderId: order.insertId,
        orderNumber,
        total,
        amountPaid: paid,
        change,
        cashierName,
        items: lines.map(({ product, quantity, lineTotal }) => ({
          product_id: product.id,
          sku: product.sku,
          product_name: product.product_name,
          quantity,
          unit_price: product.price,
          line_total: lineTotal,
        })),
      };
    } catch (error) {
      await conn.rollback(); // nothing half-saved, no corrupted records
      throw error;
    } finally {
      conn.release();
    }
  }

  async findAll(date = '') {
    const cleanDate = typeof date === 'string' ? date.trim() : '';
    const where = cleanDate ? 'WHERE DATE(o.date_created) = ?' : '';
    const params = cleanDate ? [cleanDate] : [];

    const [rows] = await pool.query(
      `SELECT o.*, u.full_name AS cashier_name
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       ${where}
       ORDER BY o.date_created DESC, o.id DESC`,
      params,
    );
    return rows;
  }

  async findWithItems(id) {
    const [orders] = await pool.query(
      `SELECT o.*, u.full_name AS cashier_name
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`,
      [id],
    );
    if (orders.length === 0) throw new NotFoundError('Order not found.');
    const [items] = await pool.query(
      `SELECT i.product_id, p.sku, p.product_name, i.quantity, i.unit_price, i.line_total
       FROM order_items i
       JOIN products p ON p.id = i.product_id
       WHERE i.order_id = ?`,
      [id],
    );
    return { ...orders[0], items };
  }

  async #nextOrderNumber(conn) {
    const day = new Date().toLocaleDateString('en-CA').replaceAll('-', ''); // local date, YYYYMMDD
    const [[row]] = await conn.query(
      "SELECT MAX(CAST(SUBSTRING_INDEX(order_number, '-', -1) AS UNSIGNED)) AS max_seq FROM orders WHERE order_number LIKE ? FOR UPDATE",
      [`ORD-${day}-%`],
    );
    const nextSeq = (row?.max_seq ?? 0) + 1;
    return `ORD-${day}-${String(nextSeq).padStart(4, '0')}`;
  }
}

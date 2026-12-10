import { ValidationError, InsufficientStockError } from '../utils/errors.js';

export class Product {
  #price;
  #stock;

  constructor({ id = null, sku, product_name, category, price, stock = 0 }) {
    this.id = id;
    this.sku = sku;
    this.product_name = product_name;
    this.category = category;
    this.price = price; // goes through the setter, so it is validated
    this.stock = stock;
  }

  get price() { return this.#price; }
  set price(value) {
    const n = Number(value);
    const rounded = Math.round(n * 100) / 100;
    if (!Number.isFinite(n) || rounded < 0.01) {
      throw new ValidationError('Price must be at least 0.01.');
    }
    this.#price = rounded;
  }

  get stock() { return this.#stock; }
  set stock(value) {
    if (!Number.isInteger(value) || value < 0) {
      throw new ValidationError('Stock must be a whole number of 0 or more.');
    }
    this.#stock = value;
  }

  get product_type() { return 'generic'; }
  get tracksStock() { return true; }
  get isLowStock() { return false; }

  isAvailable(quantity) { return this.#stock >= quantity; }

  reduceStock(quantity) {
    if (quantity > this.#stock) throw new InsufficientStockError(this.product_name, this.#stock);
    this.#stock -= quantity;
  }

  // Polymorphic: child classes override this with their own pricing rule.
  calculateTotal(quantity) { return Math.round(this.#price * quantity * 100) / 100; }
  getPricingNote() { return 'Regular price'; }

  toJSON() {
    return {
      id: this.id, sku: this.sku, product_name: this.product_name, category: this.category,
      product_type: this.product_type, price: this.price, stock: this.stock,
    };
  }

  static formatCurrency(amount) {
    return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(amount);
  }
}
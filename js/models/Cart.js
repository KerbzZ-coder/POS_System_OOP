import { CartItem } from './CartItem.js';
import { ValidationError, InsufficientStockError } from '../utils/errors.js';

export class Cart {
  #items = [];

  clear() {
    this.#items = [];
  }

  add(product, quantity = 1) {
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new ValidationError('Products added must have at least 1 quantity.');
    }
    const existing = this.find(product.id);
    const wanted = (existing ? existing.quantity : 0) + qty;
    if (!product.isAvailable(wanted)) {
      throw new InsufficientStockError(product.product_name, product.stock);
    }
    if (existing) {
      existing.quantity = wanted;
    } else {
      this.#items.push(new CartItem(product, wanted));
    }
  }

  updateQuantity(productId, quantity) {
    const item = this.find(productId);
    if (!item) {
      throw new ValidationError('This item is not in the cart.');
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty)) {
      throw new ValidationError('Quantity must be a whole number.');
    }
    if (qty < 1) {
      this.remove(item.product.id);
      return;
    }
    if (!item.product.isAvailable(qty)) {
      throw new InsufficientStockError(item.product.product_name, item.product.stock);
    }
    item.quantity = qty;
  }

  remove(productId) {
    this.#items = this.#items.filter((item) => item.product.id !== productId);
  }

  get items() {
    return [...this.#items];
  }

  get total() {
    const sum = this.#items.reduce((acc, item) => acc + item.getSubtotal(), 0);
    return Math.round(sum * 100) / 100;
  }

    get isEmpty(){ return this.#items.length === 0;}

    toOrderPayload(amountPaid) {
        return {
        items: this.#items.map(i => ({ productId: i.product.id, quantity: i.quantity })),
        amountPaid,
        };
    }

    find(productId) {
        return this.#items.find(item => item.product.id === productId);
    }
}
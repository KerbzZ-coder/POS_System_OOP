import { CartItem } from './CartItem.js';
import { Product } from './Product.js';
import { ValidationError, InsufficientStockError } from '../utils/errors.js';

// Composition: a Cart owns a private list of CartItems.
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
      existing.product = product; // keep the freshest price and stock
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

  get isEmpty() {
    return this.#items.length === 0;
  }

  toOrderPayload(amountPaid) {
    return {
      items: this.#items.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
      amountPaid,
    };
  }

  find(productId) {
    return this.#items.find((item) => item.product.id === productId);
  }

  // Snapshot for localStorage: only ids and quantities. Prices are never trusted from storage;
  // they always come from fresh Product objects when the cart is restored.
  toStorage() {
    return this.#items.map((item) => ({ productId: item.product.id, quantity: item.quantity }));
  }

  // Rebuilds the cart from a saved snapshot using the full, current product catalog.
  // Returns notes describing anything that had to change.
  restore(saved, catalog) {
    this.#items = [];
    if (!Array.isArray(saved)) return [];

    const byId = new Map(catalog.map((p) => [p.id, p]));
    let dropped = 0;
    for (const entry of saved) {
      const product = byId.get(Number(entry?.productId));
      const quantity = Number(entry?.quantity);
      if (product && Number.isInteger(quantity) && quantity >= 1 && !this.find(product.id)) {
        this.#items.push(new CartItem(product, quantity));
      } else {
        dropped += 1;
      }
    }

    const notes = this.sync(catalog);
    if (dropped > 0) notes.unshift('Some saved cart items are no longer available and were removed.');
    return notes;
  }

  // Swaps every item's Product for the latest version from the full catalog, so the cart
  // shows the same price and stock the server will use at checkout.
  // Returns notes describing price changes, reduced quantities and removed items.
  sync(catalog) {
    const latest = new Map(catalog.map((p) => [p.id, p]));
    const notes = [];
    const kept = [];

    for (const item of this.#items) {
      const fresh = latest.get(item.product.id);
      const name = item.product.product_name;

      if (!fresh) {
        notes.push(`${name} is no longer sold and was removed from the cart.`);
        continue;
      }
      if (fresh.price !== item.product.price) {
        notes.push(`${name} price changed to ${Product.formatCurrency(fresh.price)}.`);
      }
      if (!fresh.isAvailable(item.quantity)) {
        if (fresh.stock > 0) {
          notes.push(`${name}: only ${fresh.stock} left, quantity reduced.`);
          item.quantity = fresh.stock;
        } else {
          notes.push(`${name} is now out of stock and was removed from the cart.`);
          continue;
        }
      }
      item.product = fresh;
      kept.push(item);
    }

    this.#items = kept;
    return notes;
  }
}

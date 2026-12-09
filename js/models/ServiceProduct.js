// js/models/ServiceProduct.js
import { Product } from './Product.js';

export class ServiceProduct extends Product {
  constructor(data) {
    super({ ...data, stock: 0 }); // services never hold stock
  }

  get type() { return 'service'; }
  get tracksStock() { return false; }

  isAvailable() { return true; }
  reduceStock() { /* nothing to deduct for a service */ }
  getPricingNote() { return 'Service, no stock tracking'; }
}
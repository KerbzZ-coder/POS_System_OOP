// js/models/PhysicalProduct.js
import { Product } from './Product.js';

export class PhysicalProduct extends Product {
  static BULK_THRESHOLD = 10;
  static BULK_DISCOUNT = 0.1;

  constructor(data) {
    super(data);
    this.lowStockLevel = 5;
  }

  get product_type() { return 'physical'; }
  get isLowStock() { return this.stock <= this.lowStockLevel; }

  calculateTotal(quantity) {
    const total = super.calculateTotal(quantity);
    const discounted = quantity >= PhysicalProduct.BULK_THRESHOLD
      ? total * (1 - PhysicalProduct.BULK_DISCOUNT)
      : total;
    return Math.round(discounted * 100) / 100;
  }

  getPricingNote() {
    const percent = Math.round(PhysicalProduct.BULK_DISCOUNT * 100);
    return `${percent}% off for ${PhysicalProduct.BULK_THRESHOLD} or more`;
  }
}
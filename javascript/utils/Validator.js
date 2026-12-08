import { ValidationError } from './errors.js';

export class Validator {
  static required(value, label) {
    if (value === undefined || value === null || String(value).trim() === '') {
      throw new ValidationError(`${label} is required.`);
    }
  }

  static positiveNumber(value, label) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
      throw new ValidationError(`${label} must be a number greater than 0.`);
    }
  }

  static wholeNumber(value, label) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) {
      throw new ValidationError(`${label} must be a whole number of 0 or more.`);
    }
  }

  static product(data) {
    Validator.required(data.sku, 'SKU');
    Validator.required(data.product_name, 'Name');
    Validator.required(data.category, 'Category');
    if (!['physical', 'service'].includes(data.product_type)) {
      throw new ValidationError('Type must be physical or service.');
    }
    Validator.positiveNumber(data.price, 'Price');
    Validator.wholeNumber(data.stock ?? 0, 'Stock');
  }

  static orderPayload(body) {
    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      throw new ValidationError('The order has no items.');
    }
    for (const item of body.items) {
      Validator.wholeNumber(item.productId, 'Product');
      if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
        throw new ValidationError('Quantity must be at least 1.');
      }
    }
    Validator.positiveNumber(body.amountPaid, 'Amount paid');
  }
}
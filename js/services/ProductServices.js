// js/services/ProductServices.js
import { ApiClient } from './APIClient.js';
import { ProductFactory } from '../models/ProductFactory.js';
import { Validator } from '../utils/Validator.js';

export class ProductService {
  async getAll({ search = '', category = '' } = {}) {
    const params = new URLSearchParams({ search, category });
    const rows = await ApiClient.request(`/products?${params}`);
    return rows.map((row) => ProductFactory.fromRecord(row));
  }

  async create(data) {
    const body = this.#clean(data);
    Validator.product(body);
    return ApiClient.request('/products', { method: 'POST', body });
  }

  async update(id, data) {
    const body = this.#clean(data);
    Validator.product(body);
    return ApiClient.request(`/products/${Validator.id(id, 'Product')}`, { method: 'PUT', body });
  }

  async remove(id) {
    return ApiClient.request(`/products/${Validator.id(id, 'Product')}`, { method: 'DELETE' });
  }

  #clean(data) {
    // Keep a blank stock as '' so the Validator reports "Stock is required" instead of
    // Number('') silently turning it into 0.
    const rawStock = String(data.stock ?? '').trim();
    return {
      sku: String(data.sku ?? '').trim(),
      product_name: String(data.product_name ?? '').trim(),
      category: String(data.category ?? '').trim(),
      product_type: data.product_type,
      price: Number(data.price),
      stock: data.product_type === 'service' ? 0 : rawStock === '' ? '' : Number(rawStock),
    };
  }
}

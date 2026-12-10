import { ApiClient } from './APIClient.js';
import { ValidationError } from '../utils/errors.js';

export class OrderService {
  async checkout(cart, amountPaid) {
    if (cart.isEmpty) throw new ValidationError('The cart is empty.');
    const paid = Number(amountPaid);
    if (amountPaid === '' || amountPaid === null || amountPaid === undefined || !Number.isFinite(paid) || paid < cart.total) {
      throw new ValidationError('The amount paid is less than the total amount.');
    }

    return ApiClient.request('/orders', {
      method: 'POST',
      body: cart.toOrderPayload(paid),
    });
  }

  async getAll({ date = '' } = {}) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    const qs = params.toString();
    return ApiClient.request(qs ? `/orders?${qs}` : '/orders');
  }

  async getById(id) {
    return ApiClient.request(`/orders/${encodeURIComponent(id)}`);
  }
}

export { OrderService as OrderServices };
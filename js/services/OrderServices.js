// Browser workflow for checkout and viewing order history.
import { ApiClient } from './APIClient.js';
import { Validator } from '../utils/Validator.js';
import { ValidationError } from '../utils/errors.js';

export class OrderService {
  async checkout(cart, amountPaid) {
    if (cart.isEmpty) throw new ValidationError('The cart is empty.');
    const paid = Number(amountPaid);
    if (
      amountPaid === '' ||
      amountPaid === null ||
      amountPaid === undefined ||
      !Number.isFinite(paid) ||
      paid < cart.total
    ) {
      throw new ValidationError('The amount paid is less than the total amount.');
    }

    const payload = cart.toOrderPayload(Math.round(paid * 100) / 100);
    Validator.orderPayload(payload);

    return ApiClient.request('/orders', {
      method: 'POST',
      body: payload,
    });
  }

  async getAll({ date = '' } = {}) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    const qs = params.toString();
    return ApiClient.request(qs ? `/orders?${qs}` : '/orders');
  }

  async getById(id) {
    const cleanId = Validator.id(id, 'Order');
    return ApiClient.request(`/orders/${cleanId}`);
  }
}

export { OrderService as OrderServices };

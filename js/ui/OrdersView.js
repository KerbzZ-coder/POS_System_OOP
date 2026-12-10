// Manages the Orders tab: history table, date filtering, and full receipt detail modal.
import { Notifier } from './Notifier.js';

export class OrdersView {
  #bound = false;

  // Receives orderService dependency.
  constructor(orderService) {
    this.orderService = orderService;
  }

  // Binds events and loads orders matching the selected date filter.
  async refresh() {
    this.#bindEvents();
    const dateInput = document.querySelector('[data-orders-date]');
    const date = dateInput ? dateInput.value : '';
    const orders = await this.orderService.getAll({ date });
    this.render(orders);
  }

  // Renders the order history table rows.
  render(orders) {
    const tbody = document.querySelector('[data-orders-tbody]');
    if (!tbody) return;

    if (!orders || orders.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="empty-state">No orders found.</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    for (const order of orders) {
      const tr = document.createElement('tr');
      tr.dataset.orderId = order.id;

      const total = order.total_price ?? order.total_amount ?? 0;
      const created = order.date_created ?? order.created_at ?? '';

      tr.innerHTML = `
        <td class="product-sku"></td>
        <td></td>
        <td class="num">${this.#formatCurrency(total)}</td>
        <td class="num">${this.#formatCurrency(order.amount_paid)}</td>
        <td class="num">${this.#formatCurrency(order.change_amount)}</td>
        <td class="actions-col">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-view-order="${order.id}"
          >
            View Receipt
          </button>
        </td>
      `;

      const cells = tr.querySelectorAll('td');
      cells[0].textContent = order.order_number;
      cells[1].textContent = this.#formatDate(created);
      tbody.appendChild(tr);
    }
  }

  // Reloads the orders table when the date filter changes.
  async onDateFilter() {
    try {
      await this.refresh();
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  // Loads a single order with its line items and opens the receipt modal.
  async showDetail(id) {
    const modal = document.querySelector('[data-receipt-modal]');
    const body = document.querySelector('[data-receipt-body]');
    if (!modal || !body) return;

    try {
      const order = await this.orderService.getById(id);
      const total = order.total_price ?? order.total_amount ?? 0;
      const created = order.date_created ?? order.created_at ?? '';
      const items = order.items ?? [];

      const rowsHtml = items
        .map(
          (item) => `
            <tr>
              <td>${this.#escapeHtml(item.product_name ?? item.name ?? '')}</td>
              <td class="num">${item.quantity}</td>
              <td class="num">${this.#formatCurrency(item.unit_price)}</td>
              <td class="num">${this.#formatCurrency(item.line_total)}</td>
            </tr>
          `,
        )
        .join('');

      body.innerHTML = `
        <div class="summary-row">
          <span>Order #</span>
          <strong class="product-sku">${this.#escapeHtml(order.order_number)}</strong>
        </div>
        <div class="summary-row">
          <span>Date</span>
          <span>${this.#escapeHtml(this.#formatDate(created))}</span>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th class="num">Qty</th>
                <th class="num">Price</th>
                <th class="num">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="4" class="empty-state">No items.</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="summary-row summary-total">
          <span>Total</span>
          <strong>${this.#formatCurrency(total)}</strong>
        </div>
        <div class="summary-row">
          <span>Amount Paid</span>
          <strong>${this.#formatCurrency(order.amount_paid)}</strong>
        </div>
        <div class="summary-row summary-change">
          <span>Change</span>
          <strong>${this.#formatCurrency(order.change_amount)}</strong>
        </div>
      `;

      modal.hidden = false;
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    const dateInput = document.querySelector('[data-orders-date]');
    const clearBtn = document.querySelector('[data-orders-clear-date]');
    const tbody = document.querySelector('[data-orders-tbody]');
    const closeReceiptBtns = document.querySelectorAll(
      '[data-modal-close="receipt"]',
    );

    dateInput?.addEventListener('change', () => this.onDateFilter());

    clearBtn?.addEventListener('click', () => {
      if (dateInput) dateInput.value = '';
      this.onDateFilter();
    });

    tbody?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-view-order]');
      const row = event.target.closest('tr[data-order-id]');
      const id = btn?.dataset.viewOrder ?? row?.dataset.orderId;
      if (id) this.showDetail(Number(id));
    });

    closeReceiptBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = document.querySelector('[data-receipt-modal]');
        if (modal) modal.hidden = true;
      });
    });
  }

  #formatCurrency(amount) {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(Number(amount || 0));
  }

  #formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }

  #escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text ?? '');
    return div.innerHTML;
  }
}

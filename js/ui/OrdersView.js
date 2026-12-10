// Manages the Orders tab: history table, date filtering, and full receipt detail modal.
import { Product } from '../models/Product.js';
import { Notifier } from './Notifier.js';

export class OrdersView {
  #bound = false;
  #requestSeq = 0;
  #detailSeq = 0;

  // Receives orderService dependency.
  constructor(orderService) {
    this.orderService = orderService;
  }

  // Binds events and loads orders matching the selected date filter.
  async refresh() {
    this.#bindEvents();
    const dateInput = document.querySelector('[data-orders-date]');
    const date = dateInput ? dateInput.value : '';
    const seq = ++this.#requestSeq;
    const orders = await this.orderService.getAll({ date });
    if (seq !== this.#requestSeq) return;
    this.render(orders);
  }

  // Renders the order history table rows.
  render(orders) {
    const tbody = document.querySelector('[data-orders-tbody]');
    if (!tbody) return;

    if (!orders || orders.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="empty-state">No orders found.</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    for (const order of orders) {
      const tr = document.createElement('tr');
      tr.dataset.orderId = String(order.id);

      const total = order.total_price ?? order.total_amount ?? 0;
      const created = order.date_created ?? order.created_at ?? '';

      tr.innerHTML = `
        <td class="product-sku"></td>
        <td></td>
        <td></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="num"></td>
        <td class="actions-col">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-view-order=""
          >
            View Receipt
          </button>
        </td>
      `;

      const cells = tr.querySelectorAll('td');
      cells[0].textContent = order.order_number;
      cells[1].textContent = this.#formatDate(created);
      cells[2].textContent = order.cashier_name || '—';
      cells[3].textContent = Product.formatCurrency(Number(total || 0));
      cells[4].textContent = Product.formatCurrency(Number(order.amount_paid || 0));
      cells[5].textContent = Product.formatCurrency(Number(order.change_amount || 0));
      tr.querySelector('[data-view-order]').dataset.viewOrder = String(order.id);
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

  // Loads a single order with its line items and opens the receipt modal using pure DOM + textContent.
  async showDetail(id) {
    const modal = document.querySelector('[data-receipt-modal]');
    const body = document.querySelector('[data-receipt-body]');
    if (!modal || !body) return;

    const seq = ++this.#detailSeq;
    try {
      const order = await this.orderService.getById(id);
      if (seq !== this.#detailSeq) return;

      const total = order.total_price ?? order.total_amount ?? 0;
      const created = order.date_created ?? order.created_at ?? '';
      const items = order.items ?? [];

      body.innerHTML = '';

      const addSummaryRow = (label, value, { rowClass = '', valueClass = '', strong = false } = {}) => {
        const row = document.createElement('div');
        row.className = rowClass ? `summary-row ${rowClass}` : 'summary-row';
        const labelEl = document.createElement('span');
        labelEl.textContent = label;
        const valueEl = document.createElement(strong ? 'strong' : 'span');
        if (valueClass) valueEl.className = valueClass;
        valueEl.textContent = value;
        row.append(labelEl, valueEl);
        body.appendChild(row);
      };

      addSummaryRow('Order #', order.order_number ?? '', { valueClass: 'product-sku', strong: true });
      addSummaryRow('Date', this.#formatDate(created));
      addSummaryRow('Cashier', order.cashier_name || '—');

      const wrap = document.createElement('div');
      wrap.className = 'table-responsive';
      const table = document.createElement('table');
      table.className = 'data-table';
      table.innerHTML = `
        <thead>
          <tr>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Price</th>
            <th class="num">Subtotal</th>
          </tr>
        </thead>
      `;
      const tbody = document.createElement('tbody');
      if (items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No items.</td></tr>';
      } else {
        for (const item of items) {
          const tr = document.createElement('tr');
          const tdName = document.createElement('td');
          tdName.textContent = item.product_name ?? item.name ?? '';
          const tdQty = document.createElement('td');
          tdQty.className = 'num';
          tdQty.textContent = String(Number(item.quantity));
          const tdPrice = document.createElement('td');
          tdPrice.className = 'num';
          tdPrice.textContent = Product.formatCurrency(Number(item.unit_price || 0));
          const tdSub = document.createElement('td');
          tdSub.className = 'num';
          tdSub.textContent = Product.formatCurrency(Number(item.line_total || 0));
          tr.append(tdName, tdQty, tdPrice, tdSub);
          tbody.appendChild(tr);
        }
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      body.appendChild(wrap);

      addSummaryRow('Total', Product.formatCurrency(Number(total || 0)), {
        rowClass: 'summary-total',
        strong: true,
      });
      addSummaryRow('Amount Paid', Product.formatCurrency(Number(order.amount_paid || 0)), {
        strong: true,
      });
      addSummaryRow('Change', Product.formatCurrency(Number(order.change_amount || 0)), {
        rowClass: 'summary-change',
        strong: true,
      });

      modal.hidden = false;
    } catch (error) {
      if (seq === this.#detailSeq) Notifier.error(error.message);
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

  #formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }
}

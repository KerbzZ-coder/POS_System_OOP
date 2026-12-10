// Manages the Sales tab: product catalog, search/category filter, cart panel, and checkout receipt.
import { Notifier } from './Notifier.js';

export class SalesView {
  #products = [];
  #bound = false;

  // Receives productService, orderService, and cart dependencies.
  constructor(productService, orderService, cart) {
    this.productService = productService;
    this.orderService = orderService;
    this.cart = cart;
  }

  // Binds DOM events and loads initial products.
  async init() {
    this.#bindEvents();
    await this.refresh();
    this.renderCart();
  }

  // Fetches products matching the current search and category filters.
  async refresh() {
    const searchInput = document.querySelector('[data-sales-search]');
    const categorySelect = document.querySelector('[data-sales-category]');
    const search = searchInput ? searchInput.value.trim() : '';
    const category = categorySelect ? categorySelect.value : '';

    this.#products = await this.productService.getAll({ search, category });
    this.#populateCategories(this.#products, category);
    this.renderProducts(this.#products);
  }

  // Renders product cards into the Sales catalog grid.
  renderProducts(products) {
    const grid = document.querySelector('[data-product-grid]');
    if (!grid) return;

    if (!products || products.length === 0) {
      grid.innerHTML = '<p class="empty-state">No products found.</p>';
      return;
    }

    grid.innerHTML = '';
    for (const product of products) {
      const name = product.name ?? product.product_name ?? 'Unnamed';
      const type = product.type ?? product.product_type ?? 'physical';
      const tracksStock = product.tracksStock ?? type !== 'service';
      const outOfStock = tracksStock && product.stock <= 0;
      const lowStock =
        tracksStock && !outOfStock && (product.isLowStock ?? product.stock <= 5);

      const card = document.createElement('article');
      card.className = `product-card${outOfStock ? ' out-of-stock' : ''}`;

      const badgeClass = !tracksStock
        ? 'badge badge-service'
        : outOfStock
          ? 'badge out-of-stock'
          : lowStock
            ? 'badge low-stock'
            : 'badge';

      const badgeText = !tracksStock
        ? 'Service'
        : outOfStock
          ? 'Out of stock'
          : `${product.stock} in stock`;

      const note =
        typeof product.getPricingNote === 'function'
          ? product.getPricingNote()
          : '';

      card.innerHTML = `
        <div>
          <div class="product-meta">
            <span class="product-sku"></span>
            <span class="${badgeClass}">${badgeText}</span>
          </div>
          <h3 class="product-name"></h3>
          <p class="product-note"></p>
        </div>
        <div class="product-footer">
          <span class="product-price">${this.#formatCurrency(product.price)}</span>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-add-id="${product.id}"
            ${outOfStock ? 'disabled' : ''}
          >
            ${outOfStock ? 'Unavailable' : 'Add'}
          </button>
        </div>
      `;

      card.querySelector('.product-sku').textContent = product.sku;
      card.querySelector('.product-name').textContent = name;
      card.querySelector('.product-note').textContent = note;
      grid.appendChild(card);
    }
  }

  // Renders the cart items, total, and live change calculation.
  renderCart() {
    const container = document.querySelector('[data-cart-items]');
    const totalEl = document.querySelector('[data-cart-total]');
    if (!container || !totalEl) return;

    const items = this.cart.items;
    if (items.length === 0) {
      container.innerHTML =
        '<p class="empty-state">Cart is empty. Select items to add.</p>';
      totalEl.textContent = this.#formatCurrency(0);
      this.#updateChange();
      return;
    }

    container.innerHTML = '';
    for (const item of items) {
      const name = item.product.name ?? item.product.product_name ?? 'Item';
      const row = document.createElement('div');
      row.className = 'cart-item';
      row.innerHTML = `
        <div>
          <div class="cart-item-name"></div>
          <div class="product-note">
            ${this.#formatCurrency(item.product.price)} each &bull; Subtotal:
            <strong>${this.#formatCurrency(item.subtotal)}</strong>
          </div>
        </div>
        <div class="cart-item-controls">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-qty-dec="${item.product.id}"
            aria-label="Decrease quantity"
          >-</button>
          <input
            type="number"
            class="input cart-qty-input"
            min="1"
            step="1"
            value="${item.quantity}"
            data-qty-input="${item.product.id}"
            aria-label="Quantity"
          />
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-qty-inc="${item.product.id}"
            aria-label="Increase quantity"
          >+</button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            data-remove-id="${item.product.id}"
            aria-label="Remove item"
          >&times;</button>
        </div>
      `;
      row.querySelector('.cart-item-name').textContent = name;
      container.appendChild(row);
    }

    totalEl.textContent = this.#formatCurrency(this.cart.total);
    this.#updateChange();
  }

  // Adds a product to the cart by ID.
  onAddToCart(id) {
    const product = this.#products.find((p) => p.id === id);
    if (!product) return;

    try {
      this.cart.add(product, 1);
      this.renderCart();
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  // Updates an existing cart item's quantity.
  onQuantityChange(id, qty) {
    try {
      this.cart.updateQuantity(id, qty);
      this.renderCart();
    } catch (error) {
      Notifier.error(error.message);
      this.renderCart();
    }
  }

  // Submits the cart to OrderService, resets the cart, and shows the receipt.
  async onCheckout() {
    const paidInput = document.querySelector('[data-amount-paid]');
    const amountPaid = paidInput ? paidInput.value : '';

    try {
      const order = await this.orderService.checkout(this.cart, amountPaid);
      this.cart.clear();
      if (paidInput) paidInput.value = '';
      this.renderCart();
      await this.refresh();
      this.showReceipt(order);
      Notifier.success('Sale completed.');
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  // Displays the receipt modal for a completed order.
  showReceipt(order) {
    const modal = document.querySelector('[data-receipt-modal]');
    const body = document.querySelector('[data-receipt-body]');
    if (!modal || !body) return;

    body.innerHTML = `
      <div class="summary-row">
        <span>Order #</span>
        <strong data-receipt-order-number></strong>
      </div>
      <div class="summary-row">
        <span>Total</span>
        <strong>${this.#formatCurrency(order.total ?? order.total_price ?? 0)}</strong>
      </div>
      <div class="summary-row">
        <span>Change</span>
        <strong>${this.#formatCurrency(order.change ?? order.change_amount ?? 0)}</strong>
      </div>
    `;
    const orderNumEl = body.querySelector('[data-receipt-order-number]');
    if (orderNumEl) {
      orderNumEl.textContent = order.orderNumber ?? order.order_number ?? '';
    }
    modal.hidden = false;
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    const searchInput = document.querySelector('[data-sales-search]');
    const categorySelect = document.querySelector('[data-sales-category]');
    const grid = document.querySelector('[data-product-grid]');
    const cartItems = document.querySelector('[data-cart-items]');
    const clearBtn = document.querySelector('[data-cart-clear]');
    const paidInput = document.querySelector('[data-amount-paid]');
    const checkoutBtn = document.querySelector('[data-checkout-btn]');
    const closeReceiptBtns = document.querySelectorAll(
      '[data-modal-close="receipt"]',
    );

    searchInput?.addEventListener('input', () => {
      this.refresh().catch((err) => Notifier.error(err.message));
    });

    categorySelect?.addEventListener('change', () => {
      this.refresh().catch((err) => Notifier.error(err.message));
    });

    grid?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-add-id]');
      if (btn) this.onAddToCart(Number(btn.dataset.addId));
    });

    cartItems?.addEventListener('click', (event) => {
      const decBtn = event.target.closest('[data-qty-dec]');
      const incBtn = event.target.closest('[data-qty-inc]');
      const remBtn = event.target.closest('[data-remove-id]');

      if (decBtn) {
        const id = Number(decBtn.dataset.qtyDec);
        const item = this.cart.items.find((i) => i.product.id === id);
        if (item) this.onQuantityChange(id, item.quantity - 1);
      } else if (incBtn) {
        const id = Number(incBtn.dataset.qtyInc);
        const item = this.cart.items.find((i) => i.product.id === id);
        if (item) this.onQuantityChange(id, item.quantity + 1);
      } else if (remBtn) {
        this.cart.remove(Number(remBtn.dataset.removeId));
        this.renderCart();
      }
    });

    cartItems?.addEventListener('change', (event) => {
      const input = event.target.closest('[data-qty-input]');
      if (!input) return;
      this.onQuantityChange(Number(input.dataset.qtyInput), Number(input.value));
    });

    clearBtn?.addEventListener('click', () => {
      this.cart.clear();
      this.renderCart();
    });

    paidInput?.addEventListener('input', () => this.#updateChange());
    checkoutBtn?.addEventListener('click', () => this.onCheckout());

    closeReceiptBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = document.querySelector('[data-receipt-modal]');
        if (modal) modal.hidden = true;
      });
    });
  }

  #populateCategories(products, selected) {
    const select = document.querySelector('[data-sales-category]');
    if (!select) return;

    const existing = new Set(
      [...select.options].map((o) => o.value).filter(Boolean),
    );
    const categories = [
      ...new Set([...existing, ...products.map((p) => p.category)]),
    ].sort();

    select.innerHTML = '<option value="">All Categories</option>';
    for (const cat of categories) {
      const option = document.createElement('option');
      option.value = cat;
      option.textContent = cat;
      if (cat === selected) option.selected = true;
      select.appendChild(option);
    }
  }

  #updateChange() {
    const paidInput = document.querySelector('[data-amount-paid]');
    const changeEl = document.querySelector('[data-cart-change]');
    if (!changeEl) return;

    const paid = Number(paidInput?.value || 0);
    const change = Math.max(0, Math.round((paid - this.cart.total) * 100) / 100);
    changeEl.textContent = this.#formatCurrency(change);
  }

  #formatCurrency(amount) {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(Number(amount || 0));
  }
}

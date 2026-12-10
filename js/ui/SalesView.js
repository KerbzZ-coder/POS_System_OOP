// Manages the Sales tab: product catalog, search/category filter, cart panel, and checkout receipt.
import { Product } from '../models/Product.js';
import { PhysicalProduct } from '../models/PhysicalProduct.js';
import { StorageHelper } from '../utils/StorageHelper.js';
import { Notifier } from './Notifier.js';

const CART_KEY = 'pos_cart';
const FILTER_KEY = 'pos_filter';
const SEARCH_DEBOUNCE_MS = 200;

export class SalesView {
  #products = [];
  #bound = false;
  #requestSeq = 0;
  #searchTimer = null;
  #checkingOut = false;

  // Receives productService, orderService, and cart dependencies.
  constructor(productService, orderService, cart) {
    this.productService = productService;
    this.orderService = orderService;
    this.cart = cart;
  }

  // Binds DOM events, restores saved filter and cart, and loads the catalog.
  async init() {
    this.#bindEvents();

    const searchInput = document.querySelector('[data-sales-search]');
    const categorySelect = document.querySelector('[data-sales-category]');
    const savedFilter = StorageHelper.load(FILTER_KEY, null);
    const initialSearch = typeof savedFilter?.search === 'string' ? savedFilter.search : '';
    const initialCategory = typeof savedFilter?.category === 'string' ? savedFilter.category : '';

    if (searchInput) searchInput.value = initialSearch;

    // Load the full catalog first so category options and cart restoration have every product.
    const fullCatalog = await this.productService.getAll({});
    this.#populateCategories(fullCatalog, initialCategory, { replace: true });
    if (categorySelect) {
      categorySelect.value = [...categorySelect.options].some((o) => o.value === initialCategory)
        ? initialCategory
        : '';
    }

    const savedCart = StorageHelper.load(CART_KEY, []);
    const notes = this.cart.restore(savedCart, fullCatalog);
    this.#saveCart();
    for (const note of notes) Notifier.error(note);

    if (initialSearch || (categorySelect && categorySelect.value)) {
      await this.refresh({ syncCart: false });
    } else {
      this.#products = fullCatalog;
      this.renderProducts(this.#products);
    }

    this.renderCart();
  }

  // Clears in-memory state when signing out (optionally clearing saved cart/filter for next user).
  reset({ clearStorage = false } = {}) {
    clearTimeout(this.#searchTimer);
    this.#products = [];
    this.cart.clear();
    const paidInput = document.querySelector('[data-amount-paid]');
    if (paidInput) paidInput.value = '';
    if (clearStorage) {
      StorageHelper.remove(CART_KEY);
      StorageHelper.remove(FILTER_KEY);
    }
  }

  // Fetches products matching the current search and category filters and re-syncs the cart.
  async refresh({ syncCart = true } = {}) {
    const searchInput = document.querySelector('[data-sales-search]');
    const categorySelect = document.querySelector('[data-sales-category]');
    const search = searchInput ? searchInput.value.trim() : '';
    const category = categorySelect ? categorySelect.value : '';

    StorageHelper.save(FILTER_KEY, { search, category });

    const seq = ++this.#requestSeq;
    const filteredPromise = this.productService.getAll({ search, category });
    const needFull = !search && !category ? null : syncCart && !this.cart.isEmpty
      ? this.productService.getAll({})
      : null;

    const [products, fullCatalog] = await Promise.all([filteredPromise, needFull]);
    if (seq !== this.#requestSeq) return; // a newer request already finished

    this.#products = products;

    if (!search && !category) {
      this.#populateCategories(products, category, { replace: true });
    } else if (fullCatalog) {
      this.#populateCategories(fullCatalog, category, { replace: true });
    } else {
      this.#populateCategories(products, category, { replace: false });
    }

    this.renderProducts(this.#products);

    if (syncCart && !this.cart.isEmpty) {
      const catalogForSync = fullCatalog ?? (!search && !category ? products : null);
      if (catalogForSync) {
        const notes = this.cart.sync(catalogForSync);
        if (notes.length > 0) {
          this.#saveCart();
          for (const note of notes) Notifier.error(note);
        }
        this.renderCart();
      }
    }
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
            <span class="${badgeClass}"></span>
          </div>
          <h3 class="product-name"></h3>
          <p class="product-note"></p>
        </div>
        <div class="product-footer">
          <span class="product-price"></span>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-add-id=""
            ${outOfStock ? 'disabled' : ''}
          >
            ${outOfStock ? 'Unavailable' : 'Add'}
          </button>
        </div>
      `;

      card.querySelector('.product-sku').textContent = product.sku;
      card.querySelector('.badge').textContent = badgeText;
      card.querySelector('.product-name').textContent = name;
      card.querySelector('.product-note').textContent = note;
      card.querySelector('.product-price').textContent = Product.formatCurrency(product.price);
      card.querySelector('[data-add-id]').dataset.addId = String(product.id);
      grid.appendChild(card);
    }
  }

  // Renders the cart items, bulk discount tag, total, and live change calculation.
  renderCart() {
    const container = document.querySelector('[data-cart-items]');
    const totalEl = document.querySelector('[data-cart-total]');
    if (!container || !totalEl) return;

    const items = this.cart.items;
    if (items.length === 0) {
      container.innerHTML =
        '<p class="empty-state">Cart is empty. Select items to add.</p>';
      totalEl.textContent = Product.formatCurrency(0);
      this.#updateChange();
      return;
    }

    container.innerHTML = '';
    for (const item of items) {
      const name = item.product.name ?? item.product.product_name ?? 'Item';
      const hasBulkDiscount =
        item.product.product_type === 'physical' &&
        item.quantity >= PhysicalProduct.BULK_THRESHOLD;

      const row = document.createElement('div');
      row.className = 'cart-item';
      row.innerHTML = `
        <div>
          <div class="cart-item-name"></div>
          <div class="product-note">
            <span data-unit-price></span> each &bull; Subtotal:
            <strong data-line-subtotal></strong>
            ${hasBulkDiscount ? '<span class="badge badge-discount">10% bulk off</span>' : ''}
          </div>
        </div>
        <div class="cart-item-controls">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-qty-dec=""
            aria-label="Decrease quantity"
          >-</button>
          <input
            type="number"
            class="input cart-qty-input"
            min="1"
            step="1"
            value="${item.quantity}"
            data-qty-input=""
            aria-label="Quantity"
          />
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-qty-inc=""
            aria-label="Increase quantity"
          >+</button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            data-remove-id=""
            aria-label="Remove item"
          >&times;</button>
        </div>
      `;

      row.querySelector('.cart-item-name').textContent = name;
      row.querySelector('[data-unit-price]').textContent = Product.formatCurrency(item.product.price);
      row.querySelector('[data-line-subtotal]').textContent = Product.formatCurrency(item.subtotal);
      row.querySelector('[data-qty-dec]').dataset.qtyDec = String(item.product.id);
      row.querySelector('[data-qty-input]').dataset.qtyInput = String(item.product.id);
      row.querySelector('[data-qty-inc]').dataset.qtyInc = String(item.product.id);
      row.querySelector('[data-remove-id]').dataset.removeId = String(item.product.id);
      container.appendChild(row);
    }

    totalEl.textContent = Product.formatCurrency(this.cart.total);
    this.#updateChange();
  }

  // Adds a product to the cart by ID.
  onAddToCart(id) {
    const product = this.#products.find((p) => p.id === id);
    if (!product) return;

    try {
      this.cart.add(product, 1);
      this.#saveCart();
      this.renderCart();
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  // Updates an existing cart item's quantity.
  onQuantityChange(id, qty) {
    try {
      this.cart.updateQuantity(id, qty);
      this.#saveCart();
      this.renderCart();
    } catch (error) {
      Notifier.error(error.message);
      this.renderCart();
    }
  }

  // Submits the cart to OrderService, resets the cart, and shows the itemized receipt.
  async onCheckout() {
    if (this.#checkingOut) return;

    const paidInput = document.querySelector('[data-amount-paid]');
    const checkoutBtn = document.querySelector('[data-checkout-btn]');
    const amountPaid = paidInput ? paidInput.value : '';

    this.#checkingOut = true;
    if (checkoutBtn) checkoutBtn.disabled = true;

    try {
      const order = await this.orderService.checkout(this.cart, amountPaid);
      this.cart.clear();
      this.#saveCart();
      if (paidInput) paidInput.value = '';
      this.renderCart();
      this.showReceipt(order);
      Notifier.success('Sale completed.');
      // Refresh catalog stock after showing the receipt so a transient reload error
      // never hides a completed sale's receipt.
      try {
        await this.refresh({ syncCart: false });
      } catch (refreshError) {
        Notifier.error(refreshError.message);
      }
    } catch (error) {
      Notifier.error(error.message);
    } finally {
      this.#checkingOut = false;
      if (checkoutBtn) checkoutBtn.disabled = false;
    }
  }

  // Displays the itemized receipt modal for a completed order using pure DOM + textContent.
  showReceipt(order) {
    const modal = document.querySelector('[data-receipt-modal]');
    const body = document.querySelector('[data-receipt-body]');
    if (!modal || !body) return;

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

    addSummaryRow('Order #', order.orderNumber ?? order.order_number ?? '', {
      valueClass: 'product-sku',
      strong: true,
    });
    addSummaryRow('Cashier', order.cashierName ?? order.cashier_name ?? '—');

    const items = Array.isArray(order.items) ? order.items : [];
    if (items.length > 0) {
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
      table.appendChild(tbody);
      wrap.appendChild(table);
      body.appendChild(wrap);
    }

    addSummaryRow('Total', Product.formatCurrency(Number(order.total ?? order.total_price ?? 0)), {
      rowClass: 'summary-total',
      strong: true,
    });

    const amountPaid = order.amountPaid ?? order.amount_paid;
    if (amountPaid !== undefined) {
      addSummaryRow('Amount Paid', Product.formatCurrency(Number(amountPaid)), { strong: true });
    }

    addSummaryRow('Change', Product.formatCurrency(Number(order.change ?? order.change_amount ?? 0)), {
      rowClass: 'summary-change',
      strong: true,
    });

    modal.hidden = false;
  }

  #saveCart() {
    if (this.cart.isEmpty) {
      StorageHelper.remove(CART_KEY);
    } else {
      StorageHelper.save(CART_KEY, this.cart.toStorage());
    }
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
      clearTimeout(this.#searchTimer);
      this.#searchTimer = setTimeout(() => {
        this.refresh({ syncCart: false }).catch((err) => Notifier.error(err.message));
      }, SEARCH_DEBOUNCE_MS);
    });

    categorySelect?.addEventListener('change', () => {
      this.refresh({ syncCart: false }).catch((err) => Notifier.error(err.message));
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
        this.#saveCart();
        this.renderCart();
      }
    });

    cartItems?.addEventListener('change', (event) => {
      const input = event.target.closest('[data-qty-input]');
      if (!input) return;
      if (input.value.trim() === '') {
        Notifier.error('Quantity must be a whole number of 1 or more.');
        this.renderCart();
        return;
      }
      this.onQuantityChange(Number(input.dataset.qtyInput), Number(input.value));
    });

    clearBtn?.addEventListener('click', () => {
      this.cart.clear();
      this.#saveCart();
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

  #populateCategories(products, selected, { replace = false } = {}) {
    const select = document.querySelector('[data-sales-category]');
    if (!select) return;

    const existing = replace
      ? new Set()
      : new Set([...select.options].map((o) => o.value).filter(Boolean));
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
    changeEl.textContent = Product.formatCurrency(change);
  }
}

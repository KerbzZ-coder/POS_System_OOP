// Manages the Products tab: inventory table, low-stock alerts, search/category filter, and CRUD modal.
import { Product } from '../models/Product.js';
import { Notifier } from './Notifier.js';

const SEARCH_DEBOUNCE_MS = 200;

export class ProductsView {
  #products = [];
  #bound = false;
  #requestSeq = 0;
  #searchTimer = null;
  #saving = false;
  #deletingIds = new Set();

  // Receives productService dependency.
  constructor(productService) {
    this.productService = productService;
  }

  // Clears pending search timers and cached products when signing out.
  reset() {
    clearTimeout(this.#searchTimer);
    this.#products = [];
  }

  // Binds DOM events and loads products matching the current filters.
  async refresh() {
    this.#bindEvents();
    const searchInput = document.querySelector('[data-products-search]');
    const categorySelect = document.querySelector('[data-products-category]');
    const lowStockOnly = Boolean(document.querySelector('[data-products-low-stock]')?.checked);
    const search = searchInput ? searchInput.value.trim() : '';
    const category = categorySelect ? categorySelect.value : '';

    const seq = ++this.#requestSeq;
    const products = await this.productService.getAll({ search, category });
    if (seq !== this.#requestSeq) return;

    this.#products = products;
    this.#populateCategories(products, category, { replace: !search && !category });
    this.#renderSummary(products);

    const visible = lowStockOnly
      ? products.filter((p) => p.tracksStock && (p.stock <= 0 || p.isLowStock))
      : products;
    this.render(visible);
  }

  // Renders the inventory table rows with stock status badges and Edit/Delete buttons.
  render(products) {
    const tbody = document.querySelector('[data-products-tbody]');
    if (!tbody) return;

    if (!products || products.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="7" class="empty-state">No products found.</td></tr>';
      return;
    }

    tbody.innerHTML = '';
    for (const product of products) {
      const name = product.name ?? product.product_name ?? '';
      const type = product.type ?? product.product_type ?? 'physical';
      const isService = type === 'service';
      const outOfStock = !isService && product.stock <= 0;
      const lowStock = !isService && !outOfStock && product.isLowStock;

      const stockBadgeClass = isService
        ? 'badge badge-service'
        : outOfStock
          ? 'badge out-of-stock'
          : lowStock
            ? 'badge low-stock'
            : 'badge';

      const stockText = isService
        ? 'N/A'
        : outOfStock
          ? '0 (Out)'
          : lowStock
            ? `${product.stock} (Low)`
            : String(product.stock ?? 0);

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="product-sku"></td>
        <td></td>
        <td></td>
        <td>
          <span class="badge${isService ? ' badge-service' : ''}"></span>
        </td>
        <td class="num"></td>
        <td class="num"><span class="${stockBadgeClass}"></span></td>
        <td class="actions-col">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-edit-id=""
          >
            Edit
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            data-delete-id=""
          >
            Delete
          </button>
        </td>
      `;

      const cells = tr.querySelectorAll('td');
      cells[0].textContent = product.sku;
      cells[1].textContent = name;
      cells[2].textContent = product.category;
      cells[3].querySelector('.badge').textContent = isService ? 'Service' : 'Physical';
      cells[4].textContent = Product.formatCurrency(product.price);
      cells[5].querySelector('.badge').textContent = stockText;
      tr.querySelector('[data-edit-id]').dataset.editId = String(product.id);
      tr.querySelector('[data-delete-id]').dataset.deleteId = String(product.id);
      tbody.appendChild(tr);
    }
  }

  // Opens the Add/Edit Product modal, pre-filled when editing an existing product.
  openForm(product = null) {
    const modal = document.querySelector('[data-product-modal]');
    const title = document.querySelector('[data-product-modal-title]');
    const form = document.querySelector('[data-product-form]');
    const errorEl = document.querySelector('[data-product-form-error]');
    if (!modal || !form) return;

    form.reset();
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }

    const isEdit = Boolean(product);
    if (title) title.textContent = isEdit ? 'Edit Product' : 'Add Product';

    const type = product
      ? (product.type ?? product.product_type ?? 'physical')
      : 'physical';

    form.querySelector('[data-field="id"]').value = product?.id ?? '';
    form.querySelector('[data-field="sku"]').value = product?.sku ?? '';
    form.querySelector('[data-field="type"]').value = type;
    form.querySelector('[data-field="name"]').value =
      product?.name ?? product?.product_name ?? '';
    form.querySelector('[data-field="category"]').value =
      product?.category ?? '';
    form.querySelector('[data-field="price"]').value = product?.price ?? '';
    form.querySelector('[data-field="stock"]').value =
      type === 'service' ? 0 : (product ? product.stock : '');

    this.#toggleStockField(type);
    modal.hidden = false;
  }

  // Validates and saves a new or edited product through ProductService.
  async onSave(event) {
    event.preventDefault();
    if (this.#saving) return;

    const form = event.currentTarget;
    const saveBtn = form.querySelector('[data-product-save]');
    const errorEl = document.querySelector('[data-product-form-error]');
    const modal = document.querySelector('[data-product-modal]');

    const id = form.querySelector('[data-field="id"]').value.trim();
    const data = this.#readForm(form);

    this.#saving = true;
    if (saveBtn) saveBtn.disabled = true;

    try {
      if (id) {
        await this.productService.update(Number(id), data);
        Notifier.success('Product updated.');
      } else {
        await this.productService.create(data);
        Notifier.success('Product added.');
      }
      if (modal) modal.hidden = true;
      await this.refresh();
    } catch (error) {
      if (errorEl) {
        errorEl.textContent = error.message;
        errorEl.hidden = false;
      }
      Notifier.error(error.message);
    } finally {
      this.#saving = false;
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  // Confirms and deletes a product by ID, showing server messages as-is.
  async onDelete(id) {
    if (this.#deletingIds.has(id)) return;

    const product = this.#products.find((p) => p.id === id);
    const label = product?.name ?? product?.product_name ?? 'this product';
    if (!window.confirm(`Delete "${label}"?`)) return;

    this.#deletingIds.add(id);
    try {
      await this.productService.remove(id);
      Notifier.success('Product deleted.');
      await this.refresh();
    } catch (error) {
      Notifier.error(error.message);
    } finally {
      this.#deletingIds.delete(id);
    }
  }

  #renderSummary(products) {
    const el = document.querySelector('[data-inventory-summary]');
    if (!el) return;

    const physical = products.filter((p) => p.tracksStock);
    const outCount = physical.filter((p) => p.stock <= 0).length;
    const lowCount = physical.filter((p) => p.stock > 0 && p.isLowStock).length;

    if (outCount === 0 && lowCount === 0) {
      el.textContent = `${products.length} item(s) — all stocked`;
    } else {
      const parts = [];
      if (lowCount > 0) parts.push(`${lowCount} low stock`);
      if (outCount > 0) parts.push(`${outCount} out of stock`);
      el.textContent = `${products.length} item(s) · ${parts.join(' · ')}`;
    }
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    const addBtn = document.querySelector('[data-product-add-btn]');
    const searchInput = document.querySelector('[data-products-search]');
    const categorySelect = document.querySelector('[data-products-category]');
    const lowStockCheckbox = document.querySelector('[data-products-low-stock]');
    const tbody = document.querySelector('[data-products-tbody]');
    const form = document.querySelector('[data-product-form]');
    const typeSelect = form?.querySelector('[data-field="type"]');
    const closeBtns = document.querySelectorAll('[data-modal-close="product"]');

    addBtn?.addEventListener('click', () => this.openForm());

    searchInput?.addEventListener('input', () => {
      clearTimeout(this.#searchTimer);
      this.#searchTimer = setTimeout(() => {
        this.refresh().catch((err) => Notifier.error(err.message));
      }, SEARCH_DEBOUNCE_MS);
    });

    categorySelect?.addEventListener('change', () => {
      this.refresh().catch((err) => Notifier.error(err.message));
    });

    lowStockCheckbox?.addEventListener('change', () => {
      const visible = lowStockCheckbox.checked
        ? this.#products.filter((p) => p.tracksStock && (p.stock <= 0 || p.isLowStock))
        : this.#products;
      this.render(visible);
    });

    tbody?.addEventListener('click', (event) => {
      const editBtn = event.target.closest('[data-edit-id]');
      const deleteBtn = event.target.closest('[data-delete-id]');

      if (editBtn) {
        const id = Number(editBtn.dataset.editId);
        const product = this.#products.find((p) => p.id === id);
        if (product) this.openForm(product);
      } else if (deleteBtn) {
        this.onDelete(Number(deleteBtn.dataset.deleteId));
      }
    });

    typeSelect?.addEventListener('change', () => {
      this.#toggleStockField(typeSelect.value);
    });

    form?.addEventListener('submit', (event) => this.onSave(event));

    closeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = document.querySelector('[data-product-modal]');
        if (modal) modal.hidden = true;
      });
    });
  }

  #readForm(form) {
    const type = form.querySelector('[data-field="type"]').value;
    const name = form.querySelector('[data-field="name"]').value.trim();
    const rawStock = form.querySelector('[data-field="stock"]').value.trim();
    const rawPrice = form.querySelector('[data-field="price"]').value.trim();

    return {
      sku: form.querySelector('[data-field="sku"]').value.trim(),
      name,
      product_name: name,
      category: form.querySelector('[data-field="category"]').value.trim(),
      type,
      product_type: type,
      price: rawPrice === '' ? '' : Number(rawPrice),
      // Keep blank stock as '' so Validator rejects it instead of silently saving 0.
      stock: type === 'service' ? 0 : rawStock === '' ? '' : Number(rawStock),
    };
  }

  #toggleStockField(type) {
    const stockGroup = document.querySelector('[data-stock-group]');
    if (!stockGroup) return;
    stockGroup.hidden = type === 'service';
  }

  #populateCategories(products, selected, { replace = false } = {}) {
    const select = document.querySelector('[data-products-category]');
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
}

// Manages the Products tab: inventory table, search/category filter, and add/edit/delete form.
import { Notifier } from './Notifier.js';

export class ProductsView {
  #products = [];
  #bound = false;

  // Receives productService dependency.
  constructor(productService) {
    this.productService = productService;
  }

  // Binds DOM events and loads products matching the current filters.
  async refresh() {
    this.#bindEvents();
    const searchInput = document.querySelector('[data-products-search]');
    const categorySelect = document.querySelector('[data-products-category]');
    const search = searchInput ? searchInput.value.trim() : '';
    const category = categorySelect ? categorySelect.value : '';

    this.#products = await this.productService.getAll({ search, category });
    this.#populateCategories(this.#products, category);
    this.render(this.#products);
  }

  // Renders the inventory table rows with Edit and Delete buttons.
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
      const stockText = isService ? 'N/A' : String(product.stock ?? 0);

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="product-sku"></td>
        <td></td>
        <td></td>
        <td>
          <span class="badge${isService ? ' badge-service' : ''}"></span>
        </td>
        <td class="num">${this.#formatCurrency(product.price)}</td>
        <td class="num"></td>
        <td class="actions-col">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-edit-id="${product.id}"
          >
            Edit
          </button>
          <button
            type="button"
            class="btn btn-danger btn-sm"
            data-delete-id="${product.id}"
          >
            Delete
          </button>
        </td>
      `;

      const cells = tr.querySelectorAll('td');
      cells[0].textContent = product.sku;
      cells[1].textContent = name;
      cells[2].textContent = product.category;
      cells[3].querySelector('.badge').textContent = isService
        ? 'Service'
        : 'Physical';
      cells[5].textContent = stockText;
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
      type === 'service' ? 0 : (product?.stock ?? 0);

    this.#toggleStockField(type);
    modal.hidden = false;
  }

  // Validates and saves a new or edited product through ProductService.
  async onSave(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const errorEl = document.querySelector('[data-product-form-error]');
    const modal = document.querySelector('[data-product-modal]');

    const id = form.querySelector('[data-field="id"]').value.trim();
    const data = this.#readForm(form);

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
    }
  }

  // Confirms and deletes a product by ID, showing server messages as-is.
  async onDelete(id) {
    const product = this.#products.find((p) => p.id === id);
    const label = product?.name ?? product?.product_name ?? 'this product';
    if (!window.confirm(`Delete "${label}"?`)) return;

    try {
      await this.productService.remove(id);
      Notifier.success('Product deleted.');
      await this.refresh();
    } catch (error) {
      Notifier.error(error.message);
    }
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    const addBtn = document.querySelector('[data-product-add-btn]');
    const searchInput = document.querySelector('[data-products-search]');
    const categorySelect = document.querySelector('[data-products-category]');
    const tbody = document.querySelector('[data-products-tbody]');
    const form = document.querySelector('[data-product-form]');
    const typeSelect = form?.querySelector('[data-field="type"]');
    const closeBtns = document.querySelectorAll(
      '[data-modal-close="product"]',
    );

    addBtn?.addEventListener('click', () => this.openForm());

    searchInput?.addEventListener('input', () => {
      this.refresh().catch((err) => Notifier.error(err.message));
    });

    categorySelect?.addEventListener('change', () => {
      this.refresh().catch((err) => Notifier.error(err.message));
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
    const stock =
      type === 'service'
        ? 0
        : Number(form.querySelector('[data-field="stock"]').value);

    return {
      sku: form.querySelector('[data-field="sku"]').value.trim(),
      name,
      product_name: name,
      category: form.querySelector('[data-field="category"]').value.trim(),
      type,
      product_type: type,
      price: Number(form.querySelector('[data-field="price"]').value),
      stock,
    };
  }

  #toggleStockField(type) {
    const stockGroup = document.querySelector('[data-stock-group]');
    if (!stockGroup) return;
    const isService = type === 'service';
    stockGroup.hidden = isService;
  }

  #populateCategories(products, selected) {
    const select = document.querySelector('[data-products-category]');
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

  #formatCurrency(amount) {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(Number(amount || 0));
  }
}

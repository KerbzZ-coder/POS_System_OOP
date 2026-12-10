// Application entry point: wires theme toggle, tab navigation, and views.
import { Cart } from './models/Cart.js';
import { ProductService } from './services/ProductServices.js';
import { OrderService } from './services/OrderServices.js';
import { SalesView } from './ui/SalesView.js';
import { ProductsView } from './ui/ProductsView.js';
import { OrdersView } from './ui/OrdersView.js';
import { Notifier } from './ui/Notifier.js';
import { StorageHelper } from './utils/StorageHelper.js';

const themeToggle = document.querySelector('[data-theme-toggle]');
const root = document.documentElement;

const cart = new Cart();
const productService = new ProductService();
const orderService = new OrderService();

const salesView = new SalesView(productService, orderService, cart);
const productsView = new ProductsView(productService);
const ordersView = new OrdersView(orderService);

const tabViews = {
  sales: salesView,
  products: productsView,
  orders: ordersView,
};

// Applies the selected color theme and updates the toggle button label.
function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  root.dataset.theme = normalized;
  if (themeToggle) {
    themeToggle.textContent = normalized === 'dark' ? 'Light Mode' : 'Dark Mode';
  }
}

// Switches the active tab and refreshes its view.
async function showTab(name) {
  document
    .querySelectorAll('[data-tab]')
    .forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  document
    .querySelectorAll('[data-panel]')
    .forEach((panel) =>
      panel.classList.toggle('active', panel.dataset.panel === name),
    );

  const view = tabViews[name];
  if (!view) return;

  try {
    await view.refresh();
  } catch (error) {
    Notifier.error(error.message);
  }
}

// Initializes theme persistence, tab navigation, and the initial Sales view.
async function start() {
  applyTheme(StorageHelper.load('pos_theme', 'light'));

  themeToggle?.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    StorageHelper.save('pos_theme', nextTheme);
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  try {
    await salesView.init();
  } catch (error) {
    Notifier.error(error.message);
  }
}

start();

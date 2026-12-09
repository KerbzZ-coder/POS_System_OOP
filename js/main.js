// Application entry point: wires models, services, views, theme toggle, and tab navigation.
import { Cart } from './models/Cart.js';
import { ProductService } from './services/ProductService.js';
import { OrderService } from './services/OrderService.js';
import { SalesView } from './ui/SalesView.js';
import { ProductsView } from './ui/ProductsView.js';
import { OrdersView } from './ui/OrdersView.js';
import { Notifier } from './ui/Notifier.js';
import { StorageHelper } from './utils/StorageHelper.js';

const cart = new Cart();
const productService = new ProductService();
const orderService = new OrderService();

const salesView = new SalesView(productService, orderService, cart);
const productsView = new ProductsView(productService);
const ordersView = new OrdersView(orderService);

const themeToggle = document.querySelector('[data-theme-toggle]');
const root = document.documentElement;

// Applies the selected color theme and updates the toggle button label.
function applyTheme(theme) {
  root.dataset.theme = theme;
  if (themeToggle) {
    themeToggle.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
  }
}

const tabRefresh = {
  sales: () => salesView.refresh(),
  products: () => productsView.refresh(),
  orders: () => ordersView.refresh(),
};

// Switches the active tab and refreshes its view with latest data.
async function showTab(name) {
  document
    .querySelectorAll('[data-tab]')
    .forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  document
    .querySelectorAll('[data-panel]')
    .forEach((panel) =>
      panel.classList.toggle('active', panel.dataset.panel === name),
    );
  try {
    await tabRefresh[name]?.();
  } catch (error) {
    Notifier.error(error.message);
  }
}

// Initializes theme, event listeners, and the initial Sales view.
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
  await showTab('sales');
}

start();

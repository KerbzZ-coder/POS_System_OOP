// Application entry point: wires theme toggle, tab navigation, and views.
// Uncomment model, service, and view imports as each module is implemented.
// import { Cart } from './models/Cart.js';
// import { ProductService } from './services/ProductService.js';
// import { OrderService } from './services/OrderService.js';
// import { SalesView } from './ui/SalesView.js';
// import { ProductsView } from './ui/ProductsView.js';
// import { OrdersView } from './ui/OrdersView.js';
// import { Notifier } from './ui/Notifier.js';
// import { StorageHelper } from './utils/StorageHelper.js';

const themeToggle = document.querySelector('[data-theme-toggle]');
const root = document.documentElement;

// Applies the selected color theme and updates the toggle button label.
function applyTheme(theme) {
  root.dataset.theme = theme;
  if (themeToggle) {
    themeToggle.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
  }
}

// Switches the active tab and refreshes its view when wired.
async function showTab(name) {
  document
    .querySelectorAll('[data-tab]')
    .forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  document
    .querySelectorAll('[data-panel]')
    .forEach((panel) =>
      panel.classList.toggle('active', panel.dataset.panel === name),
    );
}

// Initializes theme persistence and tab navigation.
function start() {
  try {
    applyTheme(localStorage.getItem('pos_theme') || 'light');
  } catch {
    applyTheme('light');
  }

  themeToggle?.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    try {
      localStorage.setItem('pos_theme', nextTheme);
    } catch {
      // Ignore storage errors so the UI keeps running.
    }
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });
}

start();

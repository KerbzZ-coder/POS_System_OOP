// Application entry point: wires authentication, dynamic branding/app icon, tabs, theme, and views.
import { Cart } from './models/Cart.js';
import { ApiClient } from './services/APIClient.js';
import { AuthService } from './services/AuthService.js';
import { ProfileService } from './services/ProfileService.js';
import { ProductService } from './services/ProductServices.js';
import { OrderService } from './services/OrderServices.js';
import { AuthView } from './ui/AuthView.js';
import { SalesView } from './ui/SalesView.js';
import { ProductsView } from './ui/ProductsView.js';
import { OrdersView } from './ui/OrdersView.js';
import { ProfileView } from './ui/ProfileView.js';
import { Notifier } from './ui/Notifier.js';
import { StorageHelper } from './utils/StorageHelper.js';

const root = document.documentElement;
const appShell = document.querySelector('[data-app-shell]');
const themeToggle = document.querySelector('[data-theme-toggle]');
const logoutBtn = document.querySelector('[data-logout-btn]');

const cart = new Cart();
const authService = new AuthService();
const profileService = new ProfileService();
const productService = new ProductService();
const orderService = new OrderService();

const salesView = new SalesView(productService, orderService, cart);
const productsView = new ProductsView(productService);
const ordersView = new OrdersView(orderService);
const profileView = new ProfileView(profileService, {
  onProfileUpdated: (user) => applyBranding(user),
});

let isAuthenticated = false;
let currentAuthState = { needsSetup: false, allowRegistration: false, registrationOpen: false };

const authView = new AuthView(authService, {
  onAuthenticated: async (user) => {
    await enterApp(user);
  },
});

const tabViews = {
  sales: salesView,
  products: productsView,
  orders: ordersView,
  profile: profileView,
};

function storeInitials(name) {
  const words = String(name || 'POS').trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// Updates header title, cashier subtitle, logo badge, document title, and browser tab favicon.
function applyBranding(user) {
  const storeName = user?.store_name || 'POS System';
  const fullName = user?.full_name || '';

  const titleEl = document.querySelector('[data-brand-title]');
  const subtitleEl = document.querySelector('[data-brand-subtitle]');
  const badgeEl = document.querySelector('[data-brand-badge]');
  const faviconEl = document.querySelector('[data-app-favicon]');

  document.title = `${storeName} — POS`;
  if (titleEl) titleEl.textContent = storeName;
  if (subtitleEl) subtitleEl.textContent = fullName ? `Signed in as ${fullName}` : 'Point of Sale';

  const logoUrl = user?.has_logo
    ? `/api/profile/logo${user.logo_updated_at ? `?v=${encodeURIComponent(user.logo_updated_at)}` : ''}`
    : null;

  if (badgeEl) {
    badgeEl.innerHTML = '';
    if (logoUrl) {
      const img = document.createElement('img');
      img.src = logoUrl;
      img.alt = `${storeName} logo`;
      badgeEl.appendChild(img);
    } else {
      badgeEl.textContent = storeInitials(storeName);
    }
  }

  // Replace the <link rel="icon"> node so Chromium/Firefox always refresh the tab icon immediately.
  if (faviconEl) {
    const nextIcon = document.createElement('link');
    nextIcon.rel = 'icon';
    nextIcon.dataset.appFavicon = '';
    nextIcon.href = logoUrl || './css/favicon.svg';
    faviconEl.replaceWith(nextIcon);
  }
}

// Applies the selected color theme and updates the toggle button label.
function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  root.dataset.theme = normalized;
  if (themeToggle) {
    themeToggle.textContent = normalized === 'dark' ? 'Light Mode' : 'Dark Mode';
  }
}

// Switches the active tab and refreshes its view.
async function showTab(name, { skipRefresh = false } = {}) {
  document
    .querySelectorAll('[data-tab]')
    .forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  document
    .querySelectorAll('[data-panel]')
    .forEach((panel) =>
      panel.classList.toggle('active', panel.dataset.panel === name),
    );

  if (skipRefresh) return;

  const view = tabViews[name];
  if (!view) return;

  try {
    await view.refresh();
  } catch (error) {
    Notifier.error(error.message);
  }
}

async function enterApp(user) {
  isAuthenticated = true;
  currentAuthState.needsSetup = false;
  currentAuthState.registrationOpen = currentAuthState.allowRegistration;
  authView.hide();
  applyBranding(user);
  if (appShell) appShell.hidden = false;

  await showTab('sales', { skipRefresh: true });
  try {
    await salesView.init();
  } catch (error) {
    Notifier.error(error.message);
  }
}

function exitToLogin(notice = '', { clearStorage = false } = {}) {
  isAuthenticated = false;
  salesView.reset({ clearStorage });
  productsView.reset();
  profileView.reset();

  // Always close any open modals so they never cover the login screen or leak data.
  const productModal = document.querySelector('[data-product-modal]');
  const receiptModal = document.querySelector('[data-receipt-modal]');
  const receiptBody = document.querySelector('[data-receipt-body]');
  if (productModal) productModal.hidden = true;
  if (receiptModal) receiptModal.hidden = true;
  if (receiptBody) receiptBody.textContent = '';

  applyBranding(null);
  if (appShell) appShell.hidden = true;
  authView.show({ ...currentAuthState, notice });
}

async function onLogout() {
  if (logoutBtn) logoutBtn.disabled = true;
  try {
    await authService.logout();
    Notifier.success('Signed out.');
  } catch (error) {
    Notifier.error(error.message);
  } finally {
    if (logoutBtn) logoutBtn.disabled = false;
  }

  try {
    const state = await authService.me();
    currentAuthState = {
      needsSetup: Boolean(state.needsSetup),
      allowRegistration: Boolean(state.allowRegistration),
      registrationOpen: Boolean(state.registrationOpen),
    };
  } catch {
    // Fallback to last known state if server is unreachable.
  }
  exitToLogin('', { clearStorage: true });
}

// Initializes theme, global event listeners, and checks the current login session.
async function start() {
  applyTheme(StorageHelper.load('pos_theme', 'light'));

  themeToggle?.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    StorageHelper.save('pos_theme', nextTheme);
  });

  logoutBtn?.addEventListener('click', () => onLogout());

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isAuthenticated) showTab(btn.dataset.tab);
    });
  });

  ApiClient.setUnauthorizedHandler((message) => {
    if (isAuthenticated) exitToLogin(message);
  });

  try {
    const state = await authService.me();
    currentAuthState = {
      needsSetup: Boolean(state.needsSetup),
      allowRegistration: Boolean(state.allowRegistration),
      registrationOpen: Boolean(state.registrationOpen),
    };

    if (state.authenticated && state.user) {
      await enterApp(state.user);
    } else {
      exitToLogin();
    }
  } catch (error) {
    exitToLogin(error.message);
  }
}

start();

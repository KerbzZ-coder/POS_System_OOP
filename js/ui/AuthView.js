// Manages the login and first-time account registration screen.
import { Notifier } from './Notifier.js';

export class AuthView {
  #bound = false;
  #mode = 'login';
  #registrationOpen = false;
  #submitting = false;
  #onAuthenticated;

  constructor(authService, { onAuthenticated }) {
    this.authService = authService;
    this.#onAuthenticated = onAuthenticated;
  }

  // Shows the auth screen, defaulting to Register during first-time store setup.
  show({ needsSetup = false, registrationOpen = false, notice = '' } = {}) {
    this.#bindEvents();
    this.#registrationOpen = Boolean(registrationOpen);

    const screen = document.querySelector('[data-auth-screen]');
    const setupBanner = document.querySelector('[data-auth-setup-banner]');
    const registerTab = document.querySelector('[data-auth-mode="register"]');
    const closedNote = document.querySelector('[data-auth-closed-note]');

    if (setupBanner) setupBanner.hidden = !needsSetup;
    if (registerTab) registerTab.hidden = !this.#registrationOpen;
    if (closedNote) closedNote.hidden = this.#registrationOpen;

    this.#setMode(needsSetup ? 'register' : 'login');
    this.#setError(notice);

    if (screen) screen.hidden = false;
  }

  hide() {
    const screen = document.querySelector('[data-auth-screen]');
    if (screen) screen.hidden = true;
    this.#clearForms();
    this.#setError('');
  }

  #setMode(mode) {
    this.#mode = mode === 'register' && this.#registrationOpen ? 'register' : 'login';

    document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.authMode === this.#mode);
    });

    const loginForm = document.querySelector('[data-login-form]');
    const registerForm = document.querySelector('[data-register-form]');
    if (loginForm) loginForm.hidden = this.#mode !== 'login';
    if (registerForm) registerForm.hidden = this.#mode !== 'register';
    this.#setError('');
  }

  async #onLogin(event) {
    event.preventDefault();
    if (this.#submitting) return;

    const form = event.currentTarget;
    const submitBtn = form.querySelector('[type="submit"]');
    this.#setError('');
    this.#submitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const username = form.querySelector('[data-login-field="username"]').value;
      const password = form.querySelector('[data-login-field="password"]').value;
      const { user } = await this.authService.login({ username, password });
      this.#clearForms();
      Notifier.success(`Welcome back, ${user.full_name}.`);
      await this.#onAuthenticated(user);
    } catch (error) {
      this.#setError(error.message);
    } finally {
      this.#submitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async #onRegister(event) {
    event.preventDefault();
    if (this.#submitting) return;

    const form = event.currentTarget;
    const submitBtn = form.querySelector('[type="submit"]');
    this.#setError('');

    const username = form.querySelector('[data-register-field="username"]').value;
    const full_name = form.querySelector('[data-register-field="full_name"]').value;
    const store_name = form.querySelector('[data-register-field="store_name"]').value;
    const password = form.querySelector('[data-register-field="password"]').value;
    const confirm = form.querySelector('[data-register-field="confirm"]').value;

    if (password !== confirm) {
      this.#setError('Password and confirmation do not match.');
      return;
    }

    this.#submitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const { user } = await this.authService.register({
        username,
        full_name,
        store_name,
        password,
      });
      this.#clearForms();
      Notifier.success(`Account created. Welcome, ${user.full_name}!`);
      await this.#onAuthenticated(user);
    } catch (error) {
      this.#setError(error.message);
    } finally {
      this.#submitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.#setMode(btn.dataset.authMode));
    });

    document
      .querySelector('[data-login-form]')
      ?.addEventListener('submit', (e) => this.#onLogin(e));

    document
      .querySelector('[data-register-form]')
      ?.addEventListener('submit', (e) => this.#onRegister(e));
  }

  #setError(message) {
    const el = document.querySelector('[data-auth-error]');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }

  #clearForms() {
    document.querySelector('[data-login-form]')?.reset();
    document.querySelector('[data-register-form]')?.reset();
  }
}

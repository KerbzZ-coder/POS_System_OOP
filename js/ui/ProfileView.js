// Manages the Profile tab: account details, store logo / app icon upload, and password change.
import { Notifier } from './Notifier.js';

const MAX_LOGO_DIM = 256;
const MAX_LOGO_BYTES = 512 * 1024;
const ALLOWED_INPUT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

// Resizes any chosen PNG/JPEG/WebP image onto an offscreen canvas (max 256px) and re-encodes
// it as PNG. This guarantees a small icon file and strips EXIF/GPS metadata before upload.
async function resizeImageToPng(file) {
  if (!ALLOWED_INPUT_TYPES.has(file.type)) {
    throw new Error('Please pick a PNG, JPEG, or WebP image (SVG is not allowed).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_LOGO_DIM / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not process that image.');
    if (blob.size > MAX_LOGO_BYTES) {
      throw new Error('Processed logo is still larger than 512 KB. Try a simpler image.');
    }
    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export class ProfileView {
  #bound = false;
  #user = null;
  #pendingBlob = null;
  #previewUrl = null;
  #savingProfile = false;
  #savingPassword = false;
  #savingLogo = false;
  #onProfileUpdated;

  constructor(profileService, { onProfileUpdated }) {
    this.profileService = profileService;
    this.#onProfileUpdated = onProfileUpdated;
  }

  async refresh() {
    this.#bindEvents();
    const { user } = await this.profileService.getProfile();
    this.#user = user;
    this.#clearPendingLogo();
    this.#render(user);
    this.#onProfileUpdated(user);
  }

  reset() {
    this.#user = null;
    this.#clearPendingLogo();
    document.querySelector('[data-profile-form]')?.reset();
    document.querySelector('[data-password-form]')?.reset();
  }

  #render(user) {
    const usernameEl = document.querySelector('[data-profile-username]');
    if (usernameEl) usernameEl.textContent = `@${user.username}`;

    const form = document.querySelector('[data-profile-form]');
    if (form) {
      form.querySelector('[data-profile-field="full_name"]').value = user.full_name ?? '';
      form.querySelector('[data-profile-field="store_name"]').value = user.store_name ?? '';
      form.querySelector('[data-profile-field="email"]').value = user.email ?? '';
      form.querySelector('[data-profile-field="phone"]').value = user.phone ?? '';
    }

    this.#renderLogoPreview(user);
  }

  #renderLogoPreview(user) {
    const box = document.querySelector('[data-logo-preview]');
    const removeBtn = document.querySelector('[data-logo-remove-btn]');
    const uploadBtn = document.querySelector('[data-logo-upload-btn]');
    if (!box) return;

    box.innerHTML = '';

    let src = null;
    if (this.#previewUrl) {
      src = this.#previewUrl;
    } else if (user?.has_logo) {
      const version = user.logo_updated_at ? `?v=${encodeURIComponent(user.logo_updated_at)}` : '';
      src = `/api/profile/logo${version}`;
    }

    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = `${user?.store_name || 'Store'} logo`;
      box.appendChild(img);
    } else {
      const span = document.createElement('span');
      span.textContent = this.#initials(user?.store_name);
      box.appendChild(span);
    }

    if (uploadBtn) uploadBtn.disabled = !this.#pendingBlob || this.#savingLogo;
    if (removeBtn) removeBtn.hidden = !user?.has_logo;
  }

  #initials(name) {
    const words = String(name || 'POS').trim().split(/\s+/).filter(Boolean);
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }

  async #onSaveProfile(event) {
    event.preventDefault();
    if (this.#savingProfile) return;

    const form = event.currentTarget;
    const btn = form.querySelector('[type="submit"]');
    const errorEl = document.querySelector('[data-profile-error]');
    this.#setError(errorEl, '');

    const data = {
      full_name: form.querySelector('[data-profile-field="full_name"]').value,
      store_name: form.querySelector('[data-profile-field="store_name"]').value,
      email: form.querySelector('[data-profile-field="email"]').value,
      phone: form.querySelector('[data-profile-field="phone"]').value,
    };

    this.#savingProfile = true;
    if (btn) btn.disabled = true;

    try {
      const { user } = await this.profileService.updateProfile(data);
      this.#user = user;
      this.#render(user);
      this.#onProfileUpdated(user);
      Notifier.success('Profile saved.');
    } catch (error) {
      this.#setError(errorEl, error.message);
      Notifier.error(error.message);
    } finally {
      this.#savingProfile = false;
      if (btn) btn.disabled = false;
    }
  }

  async #onLogoSelected(event) {
    const file = event.target.files?.[0];
    const errorEl = document.querySelector('[data-logo-error]');
    this.#setError(errorEl, '');
    this.#clearPendingLogo();

    if (!file) {
      this.#renderLogoPreview(this.#user);
      return;
    }

    try {
      const pngBlob = await resizeImageToPng(file);
      this.#pendingBlob = pngBlob;
      this.#previewUrl = URL.createObjectURL(pngBlob);
      this.#renderLogoPreview(this.#user);
    } catch (error) {
      event.target.value = '';
      this.#setError(errorEl, error.message);
      Notifier.error(error.message);
      this.#renderLogoPreview(this.#user);
    }
  }

  async #onUploadLogo() {
    if (!this.#pendingBlob || this.#savingLogo) return;

    const uploadBtn = document.querySelector('[data-logo-upload-btn]');
    const errorEl = document.querySelector('[data-logo-error]');
    this.#setError(errorEl, '');
    this.#savingLogo = true;
    if (uploadBtn) uploadBtn.disabled = true;

    try {
      const { user } = await this.profileService.uploadLogo(this.#pendingBlob);
      this.#user = user;
      this.#clearPendingLogo();
      const input = document.querySelector('[data-logo-input]');
      if (input) input.value = '';
      this.#renderLogoPreview(user);
      this.#onProfileUpdated(user);
      Notifier.success('Store logo and app icon updated.');
    } catch (error) {
      this.#setError(errorEl, error.message);
      Notifier.error(error.message);
    } finally {
      this.#savingLogo = false;
      if (uploadBtn) uploadBtn.disabled = !this.#pendingBlob;
    }
  }

  async #onRemoveLogo() {
    if (this.#savingLogo) return;
    if (!window.confirm('Remove the store logo and restore the default app icon?')) return;

    const removeBtn = document.querySelector('[data-logo-remove-btn]');
    const errorEl = document.querySelector('[data-logo-error]');
    this.#setError(errorEl, '');
    this.#savingLogo = true;
    if (removeBtn) removeBtn.disabled = true;

    try {
      const { user } = await this.profileService.removeLogo();
      this.#user = user;
      this.#clearPendingLogo();
      const input = document.querySelector('[data-logo-input]');
      if (input) input.value = '';
      this.#renderLogoPreview(user);
      this.#onProfileUpdated(user);
      Notifier.success('Store logo removed.');
    } catch (error) {
      this.#setError(errorEl, error.message);
      Notifier.error(error.message);
    } finally {
      this.#savingLogo = false;
      if (removeBtn) removeBtn.disabled = false;
    }
  }

  async #onChangePassword(event) {
    event.preventDefault();
    if (this.#savingPassword) return;

    const form = event.currentTarget;
    const btn = form.querySelector('[type="submit"]');
    const errorEl = document.querySelector('[data-password-error]');
    this.#setError(errorEl, '');

    const currentPassword = form.querySelector('[data-password-field="current"]').value;
    const newPassword = form.querySelector('[data-password-field="next"]').value;
    const confirmPassword = form.querySelector('[data-password-field="confirm"]').value;

    this.#savingPassword = true;
    if (btn) btn.disabled = true;

    try {
      const res = await this.profileService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
        username: this.#user?.username ?? '',
      });
      form.reset();
      Notifier.success(res.message || 'Password updated.');
    } catch (error) {
      this.#setError(errorEl, error.message);
      Notifier.error(error.message);
    } finally {
      this.#savingPassword = false;
      if (btn) btn.disabled = false;
    }
  }

  #bindEvents() {
    if (this.#bound) return;
    this.#bound = true;

    document
      .querySelector('[data-profile-form]')
      ?.addEventListener('submit', (e) => this.#onSaveProfile(e));

    document
      .querySelector('[data-logo-input]')
      ?.addEventListener('change', (e) => this.#onLogoSelected(e));

    document
      .querySelector('[data-logo-upload-btn]')
      ?.addEventListener('click', () => this.#onUploadLogo());

    document
      .querySelector('[data-logo-remove-btn]')
      ?.addEventListener('click', () => this.#onRemoveLogo());

    document
      .querySelector('[data-password-form]')
      ?.addEventListener('submit', (e) => this.#onChangePassword(e));
  }

  #clearPendingLogo() {
    this.#pendingBlob = null;
    if (this.#previewUrl) {
      URL.revokeObjectURL(this.#previewUrl);
      this.#previewUrl = null;
    }
  }

  #setError(el, message) {
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }
}

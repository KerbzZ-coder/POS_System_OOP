// Browser workflow for the signed-in user's profile, password, and store logo.
import { ApiClient } from './APIClient.js';
import { Validator } from '../utils/Validator.js';
import { ValidationError } from '../utils/errors.js';

export class ProfileService {
  async getProfile() {
    return ApiClient.request('/profile');
  }

  async updateProfile(data) {
    const body = {
      full_name: String(data.full_name ?? '').trim(),
      store_name: String(data.store_name ?? '').trim(),
      email: String(data.email ?? '').trim(),
      phone: String(data.phone ?? '').trim(),
    };
    Validator.profile(body);
    return ApiClient.request('/profile', { method: 'PUT', body });
  }

  async changePassword({ currentPassword, newPassword, confirmPassword, username = '' }) {
    if (!currentPassword) throw new ValidationError('Current password is required.');
    Validator.password(newPassword, username);
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      throw new ValidationError('New password and confirmation do not match.');
    }
    return ApiClient.request('/profile/password', {
      method: 'PUT',
      body: { currentPassword, newPassword },
    });
  }

  async uploadLogo(blob) {
    if (!(blob instanceof Blob) || blob.size === 0) {
      throw new ValidationError('Please select a valid image first.');
    }
    return ApiClient.upload('/profile/logo', blob, { method: 'PUT' });
  }

  async removeLogo() {
    return ApiClient.request('/profile/logo', { method: 'DELETE' });
  }
}

// Browser workflow for authentication: session check, register, login, and logout.
import { ApiClient } from './APIClient.js';
import { Validator } from '../utils/Validator.js';
import { ValidationError } from '../utils/errors.js';

export class AuthService {
  async me() {
    return ApiClient.request('/auth/me');
  }

  async register({ username, full_name, store_name, password }) {
    const body = {
      username: String(username ?? '').trim().toLowerCase(),
      full_name: String(full_name ?? '').trim(),
      store_name: String(store_name ?? '').trim(),
      password: String(password ?? ''),
    };
    Validator.registration(body);
    return ApiClient.request('/auth/register', { method: 'POST', body });
  }

  async login({ username, password }) {
    const cleanUsername = String(username ?? '').trim().toLowerCase();
    const cleanPassword = String(password ?? '');
    if (!cleanUsername || !cleanPassword) {
      throw new ValidationError('Username and password are required.');
    }
    return ApiClient.request('/auth/login', {
      method: 'POST',
      body: { username: cleanUsername, password: cleanPassword },
    });
  }

  async logout() {
    return ApiClient.request('/auth/logout', { method: 'POST' });
  }
}

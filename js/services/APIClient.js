// Single HTTP gateway for the browser: the ONLY file allowed to call fetch().
import { ApiError } from '../utils/errors.js';

export class ApiClient {
  static #onUnauthorized = null;

  static setUnauthorizedHandler(handler) {
    ApiClient.#onUnauthorized = typeof handler === 'function' ? handler : null;
  }

  static async request(path, { method = 'GET', body } = {}) {
    return ApiClient.#send(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  // Sends raw binary data (such as a resized PNG logo Blob) to an API endpoint.
  static async upload(path, blob, { method = 'PUT' } = {}) {
    return ApiClient.#send(path, {
      method,
      headers: { 'Content-Type': blob.type || 'application/octet-stream' },
      body: blob,
    });
  }

  static async #send(path, options) {
    let response;
    try {
      response = await fetch(`/api${path}`, {
        credentials: 'same-origin',
        ...options,
      });
    } catch {
      throw new ApiError('Cannot reach the server. Is it running?', 0);
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/') && ApiClient.#onUnauthorized) {
        ApiClient.#onUnauthorized(data.message || 'Your session has expired. Please log in again.');
      }
      throw new ApiError(data.message || 'Request failed.', response.status);
    }

    return data;
  }
}

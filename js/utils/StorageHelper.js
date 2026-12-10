// Safe localStorage wrapper for persisting client preferences and state (browser only).
export class StorageHelper {
  // Returns the saved value, or `fallback` if it is missing, corrupt, or storage is blocked.
  static load(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  static save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  static remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore privacy-mode errors.
    }
  }
}

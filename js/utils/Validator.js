// Validation rules shared by the browser (instant feedback) and the server (real enforcement).
// Must stay environment-neutral: no DOM, no fetch, no Node-only modules.
import { ValidationError } from './errors.js';

// Limits mirror the column sizes in database/pos_db.sql, so bad input fails with a clear
// message instead of a database error.
export const LIMITS = Object.freeze({
  SKU: 30,
  PRODUCT_NAME: 100,
  CATEGORY: 30,
  MAX_PRICE: 1_000_000,
  MAX_STOCK: 1_000_000,
  MAX_QUANTITY: 10_000,
  MAX_ORDER_LINES: 200,
  MAX_AMOUNT_PAID: 10_000_000,
  MAX_ID: 2_147_483_647, // MySQL INT
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 128,
  FULL_NAME: 100,
  STORE_NAME: 100,
  EMAIL: 120,
  PHONE: 20,
  SEARCH: 100,
});

// A short blocklist of the most common passwords (NIST SP 800-63B recommends checking one).
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty123', 'qwertyuiop', '11111111', '00000000', 'iloveyou', 'admin123',
  'welcome1', 'abc12345', 'letmein1', 'sunshine', 'princess', 'football',
  'baseball', 'pos12345', 'store123', 'sarisari',
]);

const USERNAME_PATTERN = /^[a-z0-9_.]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/;

export class Validator {
  // Only real numbers or numeric strings count; '', null, booleans and arrays become NaN.
  static #toNumber(value) {
    if (typeof value === 'number') return value;
    if (typeof value === 'string' && value.trim() !== '') return Number(value);
    return Number.NaN;
  }

  static required(value, label) {
    if (value === undefined || value === null || String(value).trim() === '') {
      throw new ValidationError(`${label} is required.`);
    }
  }

  // Required text that fits the database column.
  static text(value, label, max) {
    Validator.required(value, label);
    if (typeof value !== 'string') throw new ValidationError(`${label} must be text.`);
    if (value.trim().length > max) {
      throw new ValidationError(`${label} must be at most ${max} characters.`);
    }
  }

  // Optional text: empty is fine, otherwise it must fit and match the pattern.
  static optionalText(value, label, max, pattern = null) {
    if (value === undefined || value === null || value === '') return;
    if (typeof value !== 'string') throw new ValidationError(`${label} must be text.`);
    const clean = value.trim();
    if (clean.length > max) throw new ValidationError(`${label} must be at most ${max} characters.`);
    if (clean && pattern && !pattern.test(clean)) throw new ValidationError(`${label} is not valid.`);
  }

  static positiveNumber(value, label, max = Number.MAX_SAFE_INTEGER) {
    const n = Validator.#toNumber(value);
    if (!Number.isFinite(n) || n <= 0) {
      throw new ValidationError(`${label} must be a number greater than 0.`);
    }
    if (n > max) throw new ValidationError(`${label} must not exceed ${max.toLocaleString('en-PH')}.`);
  }

  // Money values: must round to at least 0.01 so DECIMAL(10,2) CHECK (price > 0) never fails.
  static money(value, label, max = Number.MAX_SAFE_INTEGER) {
    const n = Validator.#toNumber(value);
    const rounded = Math.round(n * 100) / 100;
    if (!Number.isFinite(n) || rounded < 0.01) {
      throw new ValidationError(`${label} must be at least 0.01.`);
    }
    if (rounded > max) throw new ValidationError(`${label} must not exceed ${max.toLocaleString('en-PH')}.`);
  }

  static wholeNumber(value, label, max = Number.MAX_SAFE_INTEGER) {
    const n = Validator.#toNumber(value);
    if (!Number.isInteger(n) || n < 0) {
      throw new ValidationError(`${label} must be a whole number of 0 or more.`);
    }
    if (n > max) throw new ValidationError(`${label} must not exceed ${max.toLocaleString('en-PH')}.`);
  }

  // Database ids: positive integers only. Returns the number so routes can use it directly.
  static id(value, label = 'ID') {
    const n = Validator.#toNumber(value);
    if (!Number.isInteger(n) || n < 1 || n > LIMITS.MAX_ID) {
      throw new ValidationError(`${label} must be a positive whole number.`);
    }
    return n;
  }

  // Query-string text: anything that is not a plain string (e.g. ?a=1&a=2 arrays) becomes ''.
  static queryText(value, max = LIMITS.SEARCH) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
  }

  static product(data) {
    if (!data || typeof data !== 'object') throw new ValidationError('Product data is missing.');
    Validator.text(data.sku, 'SKU', LIMITS.SKU);
    Validator.text(data.product_name, 'Name', LIMITS.PRODUCT_NAME);
    Validator.text(data.category, 'Category', LIMITS.CATEGORY);
    if (!['physical', 'service'].includes(data.product_type)) {
      throw new ValidationError('Type must be physical or service.');
    }
    Validator.money(data.price, 'Price', LIMITS.MAX_PRICE);
    // A blank stock field on a physical item is a mistake, not "0 in stock".
    if (data.product_type === 'physical') {
      Validator.required(data.stock, 'Stock');
      Validator.wholeNumber(data.stock, 'Stock', LIMITS.MAX_STOCK);
    }
  }

  static orderPayload(body) {
    if (!body || !Array.isArray(body.items) || body.items.length === 0) {
      throw new ValidationError('The order has no items.');
    }
    if (body.items.length > LIMITS.MAX_ORDER_LINES) {
      throw new ValidationError(`An order can have at most ${LIMITS.MAX_ORDER_LINES} lines.`);
    }
    for (const item of body.items) {
      Validator.id(item?.productId, 'Product');
      const qty = Validator.#toNumber(item?.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > LIMITS.MAX_QUANTITY) {
        throw new ValidationError(`Quantity must be between 1 and ${LIMITS.MAX_QUANTITY}.`);
      }
    }
    Validator.money(body.amountPaid, 'Amount paid', LIMITS.MAX_AMOUNT_PAID);
  }

  // ---------- Accounts ----------

  static username(value) {
    Validator.text(value, 'Username', LIMITS.USERNAME_MAX);
    const clean = value.trim();
    if (clean.length < LIMITS.USERNAME_MIN) {
      throw new ValidationError(`Username must be at least ${LIMITS.USERNAME_MIN} characters.`);
    }
    if (!USERNAME_PATTERN.test(clean)) {
      throw new ValidationError('Username may only use lowercase letters, numbers, dots and underscores.');
    }
  }

  static password(value, username = '') {
    if (typeof value !== 'string' || value.length === 0) throw new ValidationError('Password is required.');
    if (value.length < LIMITS.PASSWORD_MIN) {
      throw new ValidationError(`Password must be at least ${LIMITS.PASSWORD_MIN} characters.`);
    }
    if (value.length > LIMITS.PASSWORD_MAX) {
      throw new ValidationError(`Password must be at most ${LIMITS.PASSWORD_MAX} characters.`);
    }
    const lower = value.toLowerCase();
    if (COMMON_PASSWORDS.has(lower)) throw new ValidationError('That password is too common. Choose another.');
    if (username && lower === String(username).toLowerCase()) {
      throw new ValidationError('Password must not be the same as the username.');
    }
  }

  static registration(data) {
    if (!data || typeof data !== 'object') throw new ValidationError('Registration data is missing.');
    Validator.username(data.username);
    Validator.text(data.full_name, 'Full name', LIMITS.FULL_NAME);
    Validator.text(data.store_name, 'Store name', LIMITS.STORE_NAME);
    Validator.password(data.password, data.username);
  }

  static profile(data) {
    if (!data || typeof data !== 'object') throw new ValidationError('Profile data is missing.');
    Validator.text(data.full_name, 'Full name', LIMITS.FULL_NAME);
    Validator.text(data.store_name, 'Store name', LIMITS.STORE_NAME);
    Validator.optionalText(data.email, 'Email', LIMITS.EMAIL, EMAIL_PATTERN);
    Validator.optionalText(data.phone, 'Phone', LIMITS.PHONE, PHONE_PATTERN);
  }
}

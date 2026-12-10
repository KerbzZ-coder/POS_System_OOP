import test from 'node:test';
import assert from 'node:assert/strict';
import { Validator } from '../js/utils/Validator.js';
import { ValidationError } from '../js/utils/errors.js';

test('Validator.product rejects blank stock on physical items but allows service items', () => {
  const base = {
    sku: 'DRK-010',
    product_name: 'Cola 330ml',
    category: 'Drinks',
    product_type: 'physical',
    price: 25,
    stock: '',
  };

  assert.throws(() => Validator.product(base), ValidationError);
  assert.throws(() => Validator.product({ ...base, price: 0.001, stock: 5 }), ValidationError);
  assert.doesNotThrow(() => Validator.product({ ...base, stock: 0 }));
  assert.doesNotThrow(() => Validator.product({ ...base, product_type: 'service', stock: '' }));
});

test('Validator enforces DB column length limits and numeric ranges', () => {
  assert.throws(
    () => Validator.product({
      sku: 'A'.repeat(31),
      product_name: 'Item',
      category: 'Drinks',
      product_type: 'physical',
      price: 10,
      stock: 5,
    }),
    ValidationError,
  );
  assert.throws(() => Validator.id('abc'), ValidationError);
  assert.throws(() => Validator.id(0), ValidationError);
  assert.throws(() => Validator.id(-5), ValidationError);
  assert.equal(Validator.id('42'), 42);
  assert.equal(Validator.queryText(['a', 'b']), '');
  assert.equal(Validator.queryText('  water  '), 'water');
});

test('Validator.registration and password enforce account rules', () => {
  assert.doesNotThrow(() => Validator.registration({
    username: 'maria_santos',
    full_name: 'Maria Santos',
    store_name: 'Aling Maria Store',
    password: 'StrongStorePassword!2026',
  }));

  // Uppercase or spaces in username rejected
  assert.throws(() => Validator.username('Maria Santos'), ValidationError);
  // Common password rejected
  assert.throws(() => Validator.password('password123', 'maria'), ValidationError);
  // Same as username rejected
  assert.throws(() => Validator.password('mariasari', 'mariasari'), ValidationError);
  // Too short rejected
  assert.throws(() => Validator.password('short7', 'maria'), ValidationError);
});

test('Validator.profile accepts optional email/phone and rejects malformed values', () => {
  assert.doesNotThrow(() => Validator.profile({
    full_name: 'Maria Santos',
    store_name: 'Aling Maria Store',
    email: '',
    phone: '',
  }));
  assert.doesNotThrow(() => Validator.profile({
    full_name: 'Maria Santos',
    store_name: 'Aling Maria Store',
    email: 'maria@example.com',
    phone: '+63 917-123-4567',
  }));
  assert.throws(() => Validator.profile({
    full_name: 'Maria Santos',
    store_name: 'Aling Maria Store',
    email: 'not-an-email',
    phone: '',
  }), ValidationError);
});

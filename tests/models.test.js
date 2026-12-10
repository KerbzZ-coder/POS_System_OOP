import test from 'node:test';
import assert from 'node:assert/strict';
import { Product } from '../js/models/Product.js';
import { PhysicalProduct } from '../js/models/PhysicalProduct.js';
import { ServiceProduct } from '../js/models/ServiceProduct.js';
import { ProductFactory } from '../js/models/ProductFactory.js';
import { Cart } from '../js/models/Cart.js';
import { InsufficientStockError, ValidationError } from '../js/utils/errors.js';

test('Product enforces encapsulated price and stock validation', () => {
  assert.throws(
    () => new PhysicalProduct({ id: 1, sku: 'A-1', product_name: 'Water', category: 'Drinks', price: 0, stock: 5 }),
    ValidationError,
  );
  assert.throws(
    () => new PhysicalProduct({ id: 1, sku: 'A-1', product_name: 'Water', category: 'Drinks', price: 0.001, stock: 5 }),
    ValidationError,
  );
  assert.throws(
    () => new PhysicalProduct({ id: 1, sku: 'A-1', product_name: 'Water', category: 'Drinks', price: 20, stock: -1 }),
    ValidationError,
  );

  const p = new PhysicalProduct({ id: 1, sku: 'A-1', product_name: 'Water', category: 'Drinks', price: 20.555, stock: 5 });
  assert.equal(p.price, 20.56);
  assert.equal(p.isLowStock, true);
  assert.equal(Product.formatCurrency(105).includes('105.00'), true);
});

test('PhysicalProduct and ServiceProduct behave polymorphically', () => {
  const physical = ProductFactory.fromRecord({
    id: 1, sku: 'DRK-001', product_name: 'Bottled Water', category: 'Drinks',
    product_type: 'physical', price: '20.00', stock: '12',
  });
  const service = ProductFactory.fromRecord({
    id: 2, sku: 'SRV-001', product_name: 'Photocopy', category: 'Services',
    product_type: 'service', price: '5.00', stock: '0',
  });

  assert.ok(physical instanceof PhysicalProduct);
  assert.ok(service instanceof ServiceProduct);
  assert.equal(typeof physical.price, 'number');

  // 9 units: regular price. 10 units: 10% bulk discount.
  assert.equal(physical.calculateTotal(9), 180);
  assert.equal(physical.calculateTotal(10), 180);
  assert.equal(physical.isAvailable(12), true);
  assert.equal(physical.isAvailable(13), false);

  // Service: no discount, always available, stock untouched.
  assert.equal(service.calculateTotal(10), 50);
  assert.equal(service.tracksStock, false);
  assert.equal(service.isAvailable(999), true);
  service.reduceStock(50);
  assert.equal(service.stock, 0);
});

test('ProductFactory rejects unknown product types', () => {
  assert.throws(
    () => ProductFactory.fromRecord({ id: 9, sku: 'X', product_name: 'Bad', category: 'Misc', product_type: 'digital', price: '10', stock: 1 }),
    ValidationError,
  );
});

test('Cart manages composition, stock checks, persistence snapshot, and live re-sync', () => {
  const water = new PhysicalProduct({ id: 1, sku: 'DRK-001', product_name: 'Water', category: 'Drinks', price: 20, stock: 15 });
  const copy = new ServiceProduct({ id: 2, sku: 'SRV-001', product_name: 'Copy', category: 'Services', price: 5 });

  const cart = new Cart();
  cart.add(water, 10); // 10% bulk discount => 180
  cart.add(copy, 2);   // 10
  assert.equal(cart.total, 190);
  assert.deepEqual(cart.toStorage(), [
    { productId: 1, quantity: 10 },
    { productId: 2, quantity: 2 },
  ]);

  assert.throws(() => cart.add(water, 6), InsufficientStockError);

  // Simulate price increase + stock drop + deleted item on refresh.
  const updatedWater = new PhysicalProduct({ id: 1, sku: 'DRK-001', product_name: 'Water', category: 'Drinks', price: 25, stock: 4 });
  const notes = cart.sync([updatedWater]);
  assert.equal(notes.length, 3); // price changed, qty reduced to 4, Copy removed
  assert.equal(cart.items.length, 1);
  assert.equal(cart.items[0].quantity, 4);
  assert.equal(cart.total, 100);

  // Restore from storage snapshot with one invalid entry.
  const restored = new Cart();
  const restoreNotes = restored.restore([{ productId: 1, quantity: 2 }, { productId: 999, quantity: 1 }], [updatedWater]);
  assert.equal(restored.items.length, 1);
  assert.equal(restored.total, 50);
  assert.equal(restoreNotes.length, 1);
});

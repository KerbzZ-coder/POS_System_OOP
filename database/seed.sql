USE pos_db;

INSERT INTO products (sku, product_name, category, product_type, price, stock) 
VALUES ('DRK-001', 'Bottled Water 500ml', 'Drinks', 'physical', 20.00, 48),
('DRK-002', 'Iced Coffee Can', 'Drinks', 'physical', 45.00, 3),
('DRK-003', 'Orange Juice 1L', 'Drinks', 'physical', 85.00, 12),
('SNK-001', 'Bread Loaf', 'Snacks', 'physical', 60.00, 15),
('SNK-002', 'Potato Chips', 'Snacks', 'physical', 35.00, 0),
('SNK-003', 'Chocolate Bar', 'Snacks', 'physical', 25.00, 30),
('SNK-004', 'Instant Noodles Cup', 'Snacks', 'physical', 28.00, 40),
('GRC-001', 'Rice 1kg', 'Groceries', 'physical', 58.00, 25),
('GRC-002', 'Cooking Oil 1L', 'Groceries', 'physical', 110.00, 10),
('GRC-003', 'Canned Sardines', 'Groceries', 'physical', 24.00, 60),
('STN-001', 'Ballpen (Blue)', 'Stationery', 'physical', 10.00, 100),
('STN-002', 'Notebook 80 leaves', 'Stationery', 'physical', 45.00, 20),
('STN-003', 'Bond Paper Short (ream)', 'Stationery', 'physical', 230.00, 8),
('SRV-001', 'Photocopy (per page)', 'Services', 'service', 5.00, 0),
('SRV-002', 'Document Printing (per page)', 'Services', 'service', 10.00, 0),
('SRV-003', 'Lamination (per sheet)', 'Services', 'service', 15.00, 0);

INSERT INTO orders (order_number, total_price, amount_paid, change_amount, date_created) VALUES
('ORD-20261201-0001', 105.00, 200.00, 95.00, '2026-12-01 10:15:00'),
('ORD-20261201-0002', 131.00, 150.00, 19.00, '2026-12-01 14:40:00'),
('ORD-20261202-0001', 154.00, 200.00, 46.00, '2026-12-02 09:05:00');

INSERT INTO order_items (product_id, order_id, quantity, unit_price, line_total) VALUES
(1, 1, 2, 20.00, 40.00),
(4, 1, 1, 60.00, 60.00),
(14, 1, 1, 5.00, 5.00),
(6, 2, 3, 25.00, 75.00),
(7, 2, 2, 28.00, 56.00),
(8, 3, 1, 58.00, 58.00),
(10, 3, 4, 24.00, 96.00);
CREATE DATABASE IF NOT EXISTS pos_db;
USE pos_db;

CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sku VARCHAR(30) NOT NULL UNIQUE, 
    product_name VARCHAR(100) NOT NULL,
    category varchar(30) NOT NULL,
    product_type ENUM("physical", "service") NOT NULL,
    price DECIMAL(10, 2) NOT NULL CHECK (price > 0),
    stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0)
);

SELECT * FROM products;

CREATE TABLE orders (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    order_number VARCHAR(30) NOT NULL UNIQUE,
    total_price DECIMAL(12, 2) NOT NULL,
    amount_paid DECIMAL(12, 2) NOT NULL,
    change_amount DECIMAL(12, 2) NOT NULL,
    date_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

SELECT * FROM orders;

CREATE TABLE order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    order_id INT NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    unit_price DECIMAL (10, 2) NOT NULL,
    line_total DECIMAL (12, 2) NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

SELECT * FROM order_items;

SELECT orders.order_number, products.product_name, order_items.quantity, order_items.unit_price, order_items.line_total
FROM order_items 
INNER JOIN products ON order_items.product_id = products.id
INNER JOIN orders ON order_items.order_id = orders.id;
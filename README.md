# POS System (IT 233 — Object-Oriented Programming)

A web-based Point of Sale (POS) and inventory system for a neighborhood retail / sari-sari store, built with **vanilla JavaScript ES modules**, **Node.js + Express 5**, and **MySQL**.

---

## Features
- **Point of Sale (Sales Tab)**: Search by product name or SKU, filter by category, manage a persistent shopping cart (`localStorage`), automatic **10% bulk discount** on 10+ units of physical items (polymorphism), real-time change calculation, and itemized receipts.
- **Inventory Management (Products Tab)**: Full Create / Read / Update / Delete with low-stock and out-of-stock indicators, a "Low / out of stock only" filter, and foreign-key protection for products with sales history.
- **Order History (Orders Tab)**: Filter sales by date (`YYYY-MM-DD`), track which cashier completed each sale, and inspect full historical receipts.
- **Store Accounts, Profile & Custom App Icon (Profile Tab)**: Create a store account, edit owner & store details, change passwords, and upload a custom store logo that updates both the header badge and browser tab icon (favicon).
- **Server-Side Integrity & Security**: Transactional checkout (`SELECT ... FOR UPDATE`), `scrypt` password hashing, `HttpOnly` / `SameSite=Strict` database-backed sessions, CSRF `Origin` checks, auth rate limiting, strict CSP & security headers, and magic-byte image validation.

---

## Prerequisites
- **Node.js** (LTS / v20+)
- **MySQL 8.0+** (or MySQL 9 / MariaDB 10.2+)

---

## First-Time Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your local MySQL credentials:
   ```bash
   cp .env.example .env
   ```
   ```env
   PORT=3000
   DB_HOST=localhost
   DB_USER=pos_user
   DB_PASSWORD=your_password_here
   DB_NAME=pos_db
   ALLOW_REGISTRATION=false
   COOKIE_SECURE=false
   ```

3. **Create and seed the database**
   - **Fresh install:**
     ```bash
     mysql -u root -p < database/pos_db.sql
     mysql -u root -p < database/seed.sql
     ```
     *(On Linux systems where `root` uses socket authentication, use `sudo mysql < ...`.)*
   - **Upgrading an existing `pos_db` database** (that already has `products`, `orders`, `order_items`):
     ```bash
     mysql -u root -p < database/migrations/001_accounts.sql
     ```

4. **Start the server**
   ```bash
   npm start
   ```
   Open [http://localhost:3000](http://localhost:3000). On first launch, you will be prompted to create the store owner account.

---

## Running Automated Tests
```bash
npm test
```
Tests run with Node's built-in `node:test` runner and cover OOP models, polymorphic pricing, cart sync/restore, shared input validation, `scrypt` password hashing, rate limiting, magic-byte image sniffing, and CSRF origin checks.

---

## Project Structure
```text
POS_System_OOP/
├── index.html
├── css/styles.css
├── js/
│   ├── main.js
│   ├── models/          # Product, PhysicalProduct, ServiceProduct, ProductFactory, CartItem, Cart
│   ├── services/        # APIClient (sole fetch wrapper), AuthService, ProfileService, ProductServices, OrderServices
│   ├── ui/              # AuthView, SalesView, ProductsView, OrdersView, ProfileView, Notifier
│   └── utils/           # errors.js, Validator.js, StorageHelper.js
├── server/
│   ├── server.js        # Express app, security headers, auth gate, central error handler
│   ├── db.js            # mysql2/promise pool
│   ├── security/        # password.js, rateLimiter.js, imageValidator.js, middleware.js
│   ├── routes/          # authRoutes.js, profileRoutes.js, productRoutes.js, orderRoutes.js
│   └── repositories/    # UserRepository.js, SessionRepository.js, ProductRepository.js, OrderRepository.js
├── database/
│   ├── pos_db.sql
│   ├── seed.sql
│   └── migrations/001_accounts.sql
├── tests/               # node:test unit tests
├── AGENTS.md
└── README.md
```

---

## Security & Operational Notes
- **Never commit `.env` or `node_modules/`.** Both are listed in `.gitignore`.
- **Adding another cashier account**: Temporarily set `ALLOW_REGISTRATION=true` in `.env`, restart the server, create the account, then set it back to `false`.
- **HTTPS**: If deployed behind an HTTPS reverse proxy, set `COOKIE_SECURE=true` in `.env`.
- **Backups**: For real store use, back up MySQL regularly (e.g., `mysqldump -u pos_user -p pos_db > pos_db_backup.sql`).

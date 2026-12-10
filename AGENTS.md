# AGENTS.md — POS System (IT 233)

Guidance for any AI coding agent (or new teammate) working in this repository.
Read this file fully before changing code. If a rule here conflicts with a request,
ask the human first.

---

## 1. Project at a glance

A small point-of-sale and inventory system for a **single neighborhood store
(sari-sari store)**, built for the IT 233 Object-Oriented Programming course.

| Layer | Tech | Folder |
|---|---|---|
| Database | MySQL 8+/9 | `database/` |
| Backend API | Node.js (ES modules) + Express 5 + `mysql2/promise` | `server/` |
| Shared domain logic | Plain JS classes (no DOM, no `fetch`) | `js/models/`, `js/utils/errors.js`, `js/utils/Validator.js` |
| Frontend | Vanilla HTML + CSS + ES modules (no framework, no bundler) | `index.html`, `css/`, `js/` |
| Tests | Built-in `node:test` (no extra dependencies) | `tests/` |

Run: `npm install` → configure `.env` → load SQL → `npm start` → open http://localhost:3000.
Test: `npm test`.

---

## 2. Architecture rules (do not break these)

1. **Layering (frontend):** `ui/` → `services/` → `APIClient` → HTTP. UI never calls `fetch` directly.
   Only `js/services/APIClient.js` may call `fetch`.
2. **Layering (backend):** `routes/` (HTTP + validation) → `repositories/` (SQL only) → `db.js`.
   Routes never write SQL; repositories never touch `req`/`res`.
3. **Shared code must be environment-neutral.** `js/models/*`, `js/utils/errors.js` and
   `js/utils/Validator.js` are imported by **both** the browser and Node. They must never use
   `document`, `window`, `localStorage`, `fetch`, or Node-only modules.
4. **The server is the source of truth.** Prices, discounts, totals, change and stock are always
   recomputed on the server inside a transaction. Client-side checks are for UX only.
5. **Validate twice, with the same rules.** The same `Validator` methods run in the browser (fast
   feedback) and on the server (real enforcement).
6. **OOP is graded.** Keep encapsulation (`#private` fields + validated setters), inheritance
   (`PhysicalProduct`/`ServiceProduct` extend `Product`), polymorphism (`calculateTotal`,
   `isAvailable`, `reduceStock`), composition (`Cart` has `CartItem`s) and the factory
   (`ProductFactory`). Do not flatten classes into plain objects.
7. **No new runtime dependencies** unless the human approves. Prefer Node built-ins
   (`node:crypto`, `node:test`). Every line must be explainable by a student during the demo.

---

## 3. Coding conventions

- ES modules everywhere; always include the `.js` extension in relative imports.
- Database column names are snake_case and are used as-is in JS objects
  (`product_name`, `product_type`, `total_price`, `date_created`, `full_name`, `store_name`).
- Money: round to 2 decimals with `Math.round(n * 100) / 100`; display with `Intl.NumberFormat('en-PH', { currency: 'PHP' })`.
- User-facing errors are thrown as the custom classes in `js/utils/errors.js`
  (`ValidationError`, `InsufficientStockError`, `NotFoundError`, `ApiError`,
  `AuthenticationError`, `ForbiddenError`, `TooManyRequestsError`). The central error handler in
  `server/server.js` maps them to HTTP status codes.
- Render untrusted text with `textContent`, never by concatenating it into `innerHTML`.
- Keep comments short and explain *why*, not *what*.
- No stray `console.log` in committed code (the server startup line is the exception).

---

## 4. Security baseline (must hold for every change)

Based on the OWASP Top 10 / OWASP ASVS Level 1, scaled to a single-store LAN app.

| Area | Standard in this project |
|---|---|
| Passwords | `crypto.scrypt` with a per-user random salt; constant-time comparison; 8–128 chars; small common-password blocklist; never logged or returned. |
| Sessions | Random 256-bit token in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` when `COOKIE_SECURE=true`). Only a SHA-256 hash of the token is stored in MySQL. 8-hour expiry. New token on every login. Logout and password change revoke sessions. |
| Access control | Every `/api/*` route requires a valid session except `POST /api/auth/register`, `POST /api/auth/login` and `GET /api/auth/me`. Profile routes only ever act on `req.user.id` (no user id in URLs). |
| Registration | Always allowed for the very first account (store setup). After that only when `ALLOW_REGISTRATION=true` in `.env`. |
| Brute force | In-memory rate limit on login/register (5 failures per 15 min per IP+username, 30 per IP) → HTTP 429. Generic "Invalid username or password." message (no user enumeration). |
| CSRF | `SameSite=Strict` cookie + `Origin` header check on all state-changing requests. |
| Injection | Parameterised SQL only (`?` placeholders). `LIKE` wildcards in search terms are escaped. |
| XSS | `textContent` for untrusted data; strict Content-Security-Policy (no inline scripts/styles, `object-src 'none'`). |
| Uploads | Logo only: PNG/JPEG/WebP, detected by **magic bytes** (not file name or MIME header), ≤ 512 KB, resized to ≤ 256 px and re-encoded as PNG in the browser (strips EXIF/GPS metadata). SVG is rejected. Stored in MySQL, served with `X-Content-Type-Options: nosniff`. |
| Headers | `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`; `X-Powered-By` disabled; `Cache-Control: no-store` on API responses. |
| Input limits | JSON bodies ≤ 20 KB; field lengths match DB column sizes; numeric ranges match DB types; route `:id` params must be positive integers. |
| Errors | 5xx responses never include SQL or stack traces; details only go to the server console. |
| Secrets | `.env` is git-ignored; `.env.example` holds placeholders only. No default/demo passwords in seed data. |

---

## 5. Current task (Dec 11, 2026) — Reliability fixes, accounts & profile, security hardening

Work happens on branch `feature/accounts-security` so `main` stays demo-ready.

### 5.1 Reliability fixes (from the code audit)
- [x] `StorageHelper.load` returns the fallback (not the raw string) when JSON is corrupt; add `remove()`.
- [x] Cart and Sales filter survive a browser refresh (`pos_cart`, `pos_filter` in `localStorage`).
- [x] Cart re-syncs with fresh product data (price/stock changes, deleted products) and tells the cashier what changed.
- [x] Checkout, product save/delete and profile forms cannot be double-submitted.
- [x] A blank Stock field on a physical product is a validation error, not silently `0`.
- [x] Search inputs are debounced and stale responses cannot overwrite newer results.
- [x] Route `:id` params are validated as positive integers; query strings are type-checked.
- [x] Field length and numeric range limits match the database schema.
- [x] `database/pos_db.sql` is re-runnable (`IF NOT EXISTS`) with no leftover debug `SELECT`s.
- [x] Unknown `/api` routes return JSON 404; body-parser errors return 4xx, not 500.
- [x] `README.md` explains setup, migration, testing and security notes.

### 5.2 Accounts & profile
- [x] Register (username, full name, store name, password) and log in / log out.
- [x] The whole app is behind login; an expired session returns the user to the login screen.
- [x] Profile tab: edit full name, store name, email, phone.
- [x] Change password (requires current password; signs out other sessions).
- [x] Upload / replace / remove a logo; the logo becomes the **app icon** (browser tab favicon and header badge) and the store name becomes the header title.
- [x] Each completed sale records the cashier (`orders.user_id`) and the receipt shows the cashier name.
- [x] Existing databases can upgrade with `database/migrations/001_accounts.sql`; the server refuses to start with a clear message if the migration is missing.

### 5.3 Security hardening
- [x] Everything in section 4 is implemented and enforced server-side.

### 5.4 Definition of done
- [x] `npm test` passes (models, validator, password hashing, rate limiter, image sniffing).
- [x] `node --check` passes for every `.js` file.
- [x] Architecture rules in section 2 still hold (no DOM in shared code, `fetch` only in `APIClient`).
- [ ] Manual smoke test after running `001_accounts.sql`: register → login → sell (incl. bulk discount) → refresh keeps cart →
      receipt shows cashier → upload logo changes favicon → change password → logout.
- [x] An independent audit against this file and industry practice has been done and its findings fixed or documented.

### 5.5 Explicitly out of scope (to avoid over-engineering)
Roles/permissions beyond "logged in", multi-store tenancy, password-reset e-mails, 2FA, OAuth,
JWTs, Redis, Docker, frontend frameworks, and server-side image processing libraries.

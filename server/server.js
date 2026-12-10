// Express server entry point: security headers, auth gate, static frontend, API routes, and central error handler.
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createProfileRoutes } from './routes/profileRoutes.js';
import { UserRepository } from './repositories/UserRepository.js';
import { SessionRepository } from './repositories/SessionRepository.js';
import {
  createRequireAuth,
  csrfOriginCheck,
  securityHeaders,
} from './security/middleware.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp() {
  const app = express();
  const userRepository = new UserRepository();
  const sessionRepository = new SessionRepository();
  const requireAuth = createRequireAuth(sessionRepository);

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '20kb' }));

  // Serve only the public frontend. Never serve the project root: it holds .env and server/.
  app.use('/css', express.static(path.join(root, 'css')));
  app.use('/js', express.static(path.join(root, 'js')));
  app.get('/', (req, res) => res.sendFile(path.join(root, 'index.html')));

  // Defense-in-depth CSRF Origin check on all state-changing API requests.
  app.use('/api', csrfOriginCheck);

  // Public auth endpoints (register, login, logout, session check).
  app.use('/api/auth', createAuthRoutes(userRepository, sessionRepository));

  // Protected endpoints: every store operation requires an active session.
  app.use('/api/profile', requireAuth, createProfileRoutes(userRepository, sessionRepository));
  app.use('/api/products', requireAuth, productRoutes);
  app.use('/api/orders', requireAuth, orderRoutes);

  // Unknown API routes return clean JSON 404 instead of Express's default HTML page.
  app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Endpoint not found.' });
  });

  // Central error handler: turns any error into a friendly JSON message.
  app.use((err, req, res, next) => {
    const statusByName = {
      ValidationError: 400,
      InsufficientStockError: 400,
      AuthenticationError: 401,
      ForbiddenError: 403,
      NotFoundError: 404,
      TooManyRequestsError: 429,
    };

    let status = statusByName[err.name] ?? 500;
    let message = err.message;

    if (err.type === 'entity.parse.failed') {
      status = 400;
      message = 'Invalid JSON in the request.';
    } else if (err.type === 'entity.too.large') {
      status = 413;
      message = 'Request body is too large.';
    } else if (err.status && err.status >= 400 && err.status < 500 && status === 500) {
      status = err.status;
      message = 'Invalid request.';
    }

    if (err.code === 'ER_DUP_ENTRY') {
      status = 409;
      if (/for key ['`](?:products\.)?sku['`]/i.test(err.sqlMessage || '')) {
        message = 'That SKU already exists.';
      } else if (/for key ['`](?:users\.)?username['`]/i.test(err.sqlMessage || '')) {
        message = 'That username is already taken.';
      } else {
        message = 'That record already exists.';
      }
    }

    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      status = 409;
      message = 'This product has sales history and cannot be deleted.';
    }

    if (err.name === 'TooManyRequestsError' && err.retryAfterSeconds) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }

    if (status === 500) {
      console.error(err);
      message = 'Something went wrong on the server.'; // never leak SQL details
    }

    res.status(status).json({ message });
  });

  return { app, sessionRepository };
}

// Verifies the accounts migration has been applied so the server fails fast with a helpful hint.
async function verifySchema() {
  const [tables] = await pool.query(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('users', 'sessions', 'products', 'orders', 'order_items')`,
  );
  const names = new Set(tables.map((t) => t.TABLE_NAME));

  const [cols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'user_id'`,
  );

  const requiredTables = ['users', 'sessions', 'products', 'orders', 'order_items'];
  const missingTables = requiredTables.filter((t) => !names.has(t));

  if (missingTables.length > 0 || cols.length === 0) {
    throw new Error(
      'Database schema is incomplete or missing accounts migration. Run database/migrations/001_accounts.sql (or database/pos_db.sql on a fresh database).',
    );
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const port = process.env.PORT || 3000;
  try {
    await pool.query('SELECT 1'); // fail fast with a clear message if MySQL is down
    await verifySchema();
    const { app, sessionRepository } = createApp();
    await sessionRepository.deleteExpired();
    app.listen(port, () => console.log(`POS running at http://localhost:${port}`));
  } catch (error) {
    console.error('Cannot start server:', error.message);
    process.exit(1);
  }
}

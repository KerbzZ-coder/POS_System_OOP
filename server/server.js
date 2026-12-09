import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import productRoutes from './routes/productRoutes.js';
// import orderRoutes from './routes/orderRoutes.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = express();

app.use(express.json());

// Serve only the public frontend. Never serve the project root: it holds .env and server/.
app.use('/css', express.static(path.join(root, 'css')));
app.use('/js', express.static(path.join(root, 'js')));
app.get('/', (req, res) => res.sendFile(path.join(root, 'index.html')));

app.use('/api/products', productRoutes);
// app.use('/api/orders', orderRoutes);

// Central error handler: turns any error into a friendly JSON message.
app.use((err, req, res, next) => {
  const statusByName = { ValidationError: 400, InsufficientStockError: 400, NotFoundError: 404 };
  let status = statusByName[err.name] ?? 500;
  let message = err.message;

  if (err.type === 'entity.parse.failed') { status = 400; message = 'Invalid JSON in the request.'; }
  if (err.code === 'ER_DUP_ENTRY') {
    status = 409;
    message = err.sqlMessage?.includes('sku') ? 'That SKU already exists.' : 'That record already exists.';
  }
  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    status = 409;
    message = 'This product has sales history and cannot be deleted.';
  }
  if (status === 500) {
    console.error(err);
    message = 'Something went wrong on the server.'; // never leak SQL details
  }
  res.status(status).json({ message });
});

const port = process.env.PORT || 3000;
try {
  await pool.query('SELECT 1'); // fail fast with a clear message if MySQL is down
  app.listen(port, () => console.log(`POS running at http://localhost:${port}`));
} catch (error) {
  console.error('Cannot connect to MySQL. Is it running, and is .env correct?', error.message);
  process.exit(1);
}
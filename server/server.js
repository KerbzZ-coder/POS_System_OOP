import 'dotenv/config';
import express from 'express';
import { pool } from './db.js';

const app = express();
app.get('/api/health', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM products');
  res.json(rows[0]);
});
app.listen(process.env.PORT || 3000, () => console.log('Server is up'));
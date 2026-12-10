// server/routes/orderRoutes.js
import { Router } from 'express';
import { OrderRepository } from '../repositories/OrderRepository.js';
import { Validator } from '../../js/utils/Validator.js';
import { ValidationError } from '../../js/utils/errors.js';

const router = Router();
const repository = new OrderRepository();

function isValidIsoDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

router.post('/', async (req, res, next) => {
  try {
    Validator.orderPayload(req.body);
    const result = await repository.create({
      ...req.body,
      userId: req.user?.id ?? null,
      cashierName: req.user?.full_name ?? null,
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const date = Validator.queryText(req.query.date, 30);
    if (date && !isValidIsoDate(date)) {
      throw new ValidationError('Date must be a valid YYYY-MM-DD date.');
    }
    res.json(await repository.findAll(date));
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = Validator.id(req.params.id, 'Order');
    res.json(await repository.findWithItems(id));
  } catch (error) {
    next(error);
  }
});

export default router;

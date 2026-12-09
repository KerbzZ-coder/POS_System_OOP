// server/routes/orderRoutes.js
import { Router } from 'express';
import { OrderRepository } from '../repositories/OrderRepository.js';
import { Validator } from '../../js/utils/Validator.js';
import { ValidationError } from '../../js/utils/errors.js';

const router = Router();
const repository = new OrderRepository();

router.post('/', async (req, res, next) => {
  try {
    Validator.orderPayload(req.body);
    res.status(201).json(await repository.create(req.body));
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const date = req.query.date ?? '';
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ValidationError('Date must be in YYYY-MM-DD format.');
    }
    res.json(await repository.findAll(date));
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    res.json(await repository.findWithItems(Number(req.params.id)));
  } catch (error) { next(error); }
});

export default router;
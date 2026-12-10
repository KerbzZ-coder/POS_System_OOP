import { Router } from 'express';
import { ProductRepository } from '../repositories/ProductRepository.js';
import { Validator, LIMITS } from '../../js/utils/Validator.js';

const router = Router();
const repository = new ProductRepository();

router.get('/', async (req, res, next) => {
  try {
    const search = Validator.queryText(req.query.search, LIMITS.SEARCH);
    const category = Validator.queryText(req.query.category, LIMITS.CATEGORY);
    res.json(await repository.search(search, category));
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    Validator.product(req.body);
    res.status(201).json(await repository.create(req.body));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Validator.id(req.params.id, 'Product');
    Validator.product(req.body);
    res.json(await repository.update(id, req.body));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await repository.remove(Validator.id(req.params.id, 'Product'));
    res.json({ message: 'Product deleted.' });
  } catch (error) {
    next(error);
  }
});

export default router;

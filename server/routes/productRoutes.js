import { Router } from 'express';
import { ProductRepository } from '../repositories/ProductRepository.js';
import { Validator } from '../../javascript/utils/Validator.js';

const router = new Router();
const repository = new ProductRepository();

router.get('/', async (req, res, next) => {
    try{
        res.json(await repository.search(req.query.search, req.query.category));
    } catch (error){
        next(error);
    }
});

router.post('/', async (req, res, next) => {
    try{
        Validator.product(req.body);
        res.status(201).json(await repository.create(req.body));
    } catch (error){
        next(error);
    }
});

router.put('/:id', async (req, res, next) => {
    try{
        Validator.product(req.body);
        res.status(201).json(await repository.update(Number(req.params.id), req.body));
    } catch (error) {
        next(error);
    }
});

router.delete('/:id', async (req, res, next) => {
    try{
        await repository.remove(Number(req.params.id));
        res.json({message: 'Product deleted.' });
    } catch (error){
        next(error);
    }
});
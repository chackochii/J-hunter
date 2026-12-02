import { Router } from 'express';
import { create, getAll, remove, update } from '../modules/company/controller/companyController.js';
import { limits } from '../middleware/rateLimiter.js';

const router = Router();

router.get('/', getAll);
router.post('/', limits.boardCheck, create); // { url } or { ats, slug }, optional { name }: checks the board, then saves
router.patch('/:id', update); // { enabled?, name? }
router.delete('/:id', remove);

export default router;

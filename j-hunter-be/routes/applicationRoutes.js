import { Router } from 'express';
import { create, getAll, remove, update } from '../modules/application/controller/applicationController.js';

const router = Router();

router.get('/', getAll);
router.post('/', create); // manual entry: a job found elsewhere
router.patch('/:id', update);
router.delete('/:id', remove);

export default router;

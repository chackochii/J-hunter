import { Router } from 'express';
import { getAll } from '../modules/source/controller/sourceController.js';

const router = Router();

router.get('/', getAll);

export default router;

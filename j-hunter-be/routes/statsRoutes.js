import { Router } from 'express';
import { getAll } from '../modules/stats/controller/statsController.js';

const router = Router();

router.get('/', getAll);

export default router;

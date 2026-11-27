import { Router } from 'express';
import { start, status } from '../modules/refresh/controller/refreshController.js';

const router = Router();

router.post('/', start); // { sources?: [...], force?: bool }
router.get('/status', status);

export default router;

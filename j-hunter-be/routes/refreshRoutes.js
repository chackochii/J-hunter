import { Router } from 'express';
import { start, status } from '../modules/refresh/controller/refreshController.js';
import { limits } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/', limits.refresh, start); // { sources?: [...], force?: bool }
router.get('/status', status);

export default router;

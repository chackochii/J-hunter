import express, { Router } from 'express';
import { getOne, markSeen, readResume, update } from '../modules/profile/controller/profileController.js';
import { limits } from '../middleware/rateLimiter.js';

const router = Router();

router.get('/', getOne);
router.put('/', limits.rescore, update); // re-scores every job
router.post('/seen', markSeen);
// The resume file is the request body (any content type), read into memory and not stored.
router.post('/resume', limits.resume, express.raw({ type: () => true, limit: '5mb' }), readResume);

export default router;

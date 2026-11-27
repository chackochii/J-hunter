import { Router } from 'express';
import { getOne, markSeen, update } from '../modules/profile/controller/profileController.js';

const router = Router();

router.get('/', getOne);
router.put('/', update); // re-scores every job
router.post('/seen', markSeen);

export default router;

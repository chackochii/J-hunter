import { Router } from 'express';
import { getAll, getOne, track, update } from '../modules/job/controller/jobController.js';

const router = Router();

// ?market=&q=&minScore=&workMode=&source=&indiaEligibleOnly=&postedWithinDays=&newOnly=&sort=score|date|new&page=&limit=
router.get('/', getAll);
router.get('/:id', getOne);
router.patch('/:id', update); // { hidden }
router.post('/:id/track', track); // { status }

export default router;

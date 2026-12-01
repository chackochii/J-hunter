import { Router } from 'express';
import { getAll, getHiddenSummary, getOne, importOne, track, update } from '../modules/job/controller/jobController.js';

const router = Router();

// ?market=&q=&minScore=&workMode=&source=&indiaEligibleOnly=&postedWithinDays=&newOnly=
//  &experience=fits|fits_stated&minSalaryLpa=&onlyHidden=&sort=score|date|new&page=&limit=
router.get('/', getAll);
router.get('/hidden-summary', getHiddenSummary); // hidden jobs per reason
router.post('/import', importOne); // one job from the browser extension: { title, url, …, track? }
router.get('/:id', getOne);
router.patch('/:id', update); // { hidden, reason?, blockCompany?, hideTitleWord?, undoRules? }
router.post('/:id/track', track); // { status }

export default router;

import { Router } from 'express';
import applicationRoutes from './applicationRoutes.js';
import companyRoutes from './companyRoutes.js';
import jobRoutes from './jobRoutes.js';
import profileRoutes from './profileRoutes.js';
import refreshRoutes from './refreshRoutes.js';
import sourceRoutes from './sourceRoutes.js';
import statsRoutes from './statsRoutes.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({ message: 'J-Hunter API working' });
});

router.use('/applications', applicationRoutes); // the application tracker (Kanban)
router.use('/companies', companyRoutes); // companies whose careers boards are read
router.use('/jobs', jobRoutes); // aggregated jobs: list, filters, hide, track
router.use('/profile', profileRoutes); // skills and preferences used for match scoring
router.use('/refresh', refreshRoutes); // start a refresh, poll its progress
router.use('/sources', sourceRoutes); // every job board / API with its status
router.use('/stats', statsRoutes); // header counters and alerts

export default router;

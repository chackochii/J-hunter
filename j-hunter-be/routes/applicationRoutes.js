import { Router } from 'express';
import {
  create,
  getAll,
  getReminders,
  postFollowUp,
  remove,
  update,
} from '../modules/application/controller/applicationController.js';

const router = Router();

router.get('/', getAll);
router.get('/reminders', getReminders); // follow-ups and next steps that are due
router.post('/', create); // manual entry: a job found elsewhere
router.patch('/:id', update);
router.post('/:id/follow-up', postFollowUp); // { action: 'done' | 'snooze' | 'stop', days? }
router.delete('/:id', remove);

export default router;

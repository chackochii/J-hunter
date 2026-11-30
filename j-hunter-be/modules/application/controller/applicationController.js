import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import {
  createApplication,
  deleteApplication,
  followUp,
  listApplications,
  listReminders,
  updateApplication,
} from '../service/applicationService.js';

export const getAll = asyncHandler(async (req, res) => {
  successResponse(res, { data: await listApplications() });
});

// GET /api/applications/reminders → due follow-ups and next steps
export const getReminders = asyncHandler(async (req, res) => {
  successResponse(res, { data: await listReminders() });
});

export const create = asyncHandler(async (req, res) => {
  successResponse(res, { data: await createApplication(req.body) }, 201);
});

export const update = asyncHandler(async (req, res) => {
  successResponse(res, { data: await updateApplication(req.params.id, req.body) });
});

// POST /api/applications/:id/follow-up { action: 'done' | 'snooze' | 'stop', days? }
export const postFollowUp = asyncHandler(async (req, res) => {
  successResponse(res, { data: await followUp(req.params.id, req.body || {}) });
});

export const remove = asyncHandler(async (req, res) => {
  await deleteApplication(req.params.id);
  successResponse(res, { message: 'Application deleted' });
});

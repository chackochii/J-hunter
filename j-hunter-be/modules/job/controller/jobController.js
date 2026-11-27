import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { getJob, listJobs, setJobHidden, trackJob } from '../service/jobService.js';

// GET /api/jobs → { data: [...jobs], total, page, pageSize, pages, counts, lastVisitAt }
export const getAll = asyncHandler(async (req, res) => {
  const { items, ...meta } = await listJobs(req.query);
  successResponse(res, { data: items, ...meta });
});

export const getOne = asyncHandler(async (req, res) => {
  successResponse(res, { data: await getJob(req.params.id) });
});

// PATCH /api/jobs/:id  { hidden: true|false }
export const update = asyncHandler(async (req, res) => {
  successResponse(res, { data: await setJobHidden(req.params.id, req.body?.hidden) });
});

// POST /api/jobs/:id/track  { status } → creates or moves the job's tracker card
export const track = asyncHandler(async (req, res) => {
  const app = await trackJob(req.params.id, req.body?.status || 'saved');
  successResponse(res, { data: app }, 201);
});

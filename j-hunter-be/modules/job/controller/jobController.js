import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { getJob, hiddenSummary, listJobs, setJobHidden, trackJob } from '../service/jobService.js';
import { importJob } from '../service/importService.js';

// GET /api/jobs → { data: [...jobs], total, page, pageSize, pages, counts, lastVisitAt }
export const getAll = asyncHandler(async (req, res) => {
  const { items, ...meta } = await listJobs(req.query);
  successResponse(res, { data: items, ...meta });
});

export const getOne = asyncHandler(async (req, res) => {
  successResponse(res, { data: await getJob(req.params.id) });
});

// GET /api/jobs/hidden-summary → { too_senior: 3, wrong_stack: 5, rule: 12, … }
export const getHiddenSummary = asyncHandler(async (req, res) => {
  successResponse(res, { data: await hiddenSummary() });
});

// PATCH /api/jobs/:id  { hidden, reason?, blockCompany?, hideTitleWord?, undoRules? }
export const update = asyncHandler(async (req, res) => {
  successResponse(res, { data: await setJobHidden(req.params.id, req.body || {}) });
});

// POST /api/jobs/import  { title, url, company?, location?, descriptionHtml?, remote?, track? }
// One job saved from the browser extension. → { job, application, created, note }
export const importOne = asyncHandler(async (req, res) => {
  const result = await importJob(req.body || {});
  successResponse(res, { data: result }, result.created ? 201 : 200);
});

// POST /api/jobs/:id/track  { status } → creates or moves the job's tracker card
export const track = asyncHandler(async (req, res) => {
  const app = await trackJob(req.params.id, req.body?.status || 'saved');
  successResponse(res, { data: app }, 201);
});

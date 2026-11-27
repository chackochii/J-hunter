import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { getStats } from '../service/statsService.js';

// GET /api/stats → bucket counts, new-since-visit, alerts, recent runs, refresh progress.
export const getAll = asyncHandler(async (req, res) => {
  successResponse(res, { data: await getStats() });
});

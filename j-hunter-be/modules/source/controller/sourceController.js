import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { listSources } from '../service/sourceService.js';

// GET /api/sources → { data: { active, planned, schedule } }
export const getAll = asyncHandler(async (req, res) => {
  successResponse(res, { data: await listSources() });
});

import asyncHandler from '../../../utils/asyncHandler.js';
import { errorResponse, successResponse } from '../../../utils/apiResponse.js';
import { SOURCE_BY_KEY } from '../../source/connectors/index.js';
import { getRefreshStatus, startRefresh } from '../service/aggregatorService.js';

// POST /api/refresh  { sources?: [...keys], force?: bool } → starts a background refresh (202).
export const start = asyncHandler(async (req, res) => {
  const only = Array.isArray(req.body?.sources) ? req.body.sources.filter((k) => SOURCE_BY_KEY[k]) : null;
  const result = await startRefresh({ trigger: 'manual', only: only?.length ? only : null, force: Boolean(req.body?.force) });
  if (!result.started) return errorResponse(res, 'A refresh is already running', 409);
  successResponse(res, { data: result }, 202);
});

// GET /api/refresh/status → progress of the running refresh, polled by the header.
export const status = (req, res) => successResponse(res, { data: getRefreshStatus() });

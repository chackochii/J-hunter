import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import {
  createApplication,
  deleteApplication,
  listApplications,
  updateApplication,
} from '../service/applicationService.js';

export const getAll = asyncHandler(async (req, res) => {
  successResponse(res, { data: await listApplications() });
});

export const create = asyncHandler(async (req, res) => {
  successResponse(res, { data: await createApplication(req.body) }, 201);
});

export const update = asyncHandler(async (req, res) => {
  successResponse(res, { data: await updateApplication(req.params.id, req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await deleteApplication(req.params.id);
  successResponse(res, { message: 'Application deleted' });
});

import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { addCompany, listCompanies, removeCompany, updateCompany } from '../service/companyService.js';

// GET /api/companies → { data: { boards: [...], companies: [...] } }
export const getAll = asyncHandler(async (req, res) => {
  successResponse(res, { data: await listCompanies() });
});

// POST /api/companies { url } | { ats, slug }, { name? } → checks the board live, then saves it
export const create = asyncHandler(async (req, res) => {
  successResponse(res, { data: await addCompany(req.body || {}) }, 201);
});

// PATCH /api/companies/:id { enabled?, name? }
export const update = asyncHandler(async (req, res) => {
  successResponse(res, { data: await updateCompany(req.params.id, req.body || {}) });
});

// DELETE /api/companies/:id (not for built-in companies)
export const remove = asyncHandler(async (req, res) => {
  successResponse(res, { data: await removeCompany(req.params.id) });
});

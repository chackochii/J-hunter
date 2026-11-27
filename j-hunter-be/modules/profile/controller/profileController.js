import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { getProfile, markProfileSeen, updateProfile } from '../service/profileService.js';
import { rescoreAll } from '../../job/service/jobService.js';

export const getOne = asyncHandler(async (req, res) => {
  successResponse(res, { data: await getProfile() });
});

// PUT /api/profile → saves, then re-scores every job against the new profile.
export const update = asyncHandler(async (req, res) => {
  const profile = await updateProfile(req.body);
  const rescored = await rescoreAll(profile);
  successResponse(res, { data: { profile, rescored }, message: `Profile saved. Re-scored ${rescored} jobs.` });
});

// POST /api/profile/seen → clears "New" badges and the alert counter.
export const markSeen = asyncHandler(async (req, res) => {
  successResponse(res, { data: { lastVisitAt: await markProfileSeen() } });
});

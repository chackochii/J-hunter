import asyncHandler from '../../../utils/asyncHandler.js';
import { successResponse } from '../../../utils/apiResponse.js';
import { httpError } from '../../../utils/httpError.js';
import { getProfile, markProfileSeen, updateProfile } from '../service/profileService.js';
import { rescoreAll } from '../../job/service/jobService.js';
import { analyzeResume, extractText } from '../service/resumeService.js';

export const getOne = asyncHandler(async (req, res) => {
  successResponse(res, { data: await getProfile() });
});

// PUT /api/profile → saves, then re-scores every job against the new profile.
export const update = asyncHandler(async (req, res) => {
  const profile = await updateProfile(req.body);
  const rescored = await rescoreAll(profile);
  successResponse(res, { data: { profile, rescored }, message: `Profile saved. Re-scored ${rescored} jobs.` });
});

// POST /api/profile/resume  (body = the PDF, DOCX or text file itself, up to 5 MB)
// → suggestions for the profile: { chars, name, years, skills }. Saves nothing and keeps no copy.
export const readResume = asyncHandler(async (req, res) => {
  const text = await extractText(req.body);
  if (text.trim().length < 80) {
    throw httpError(400, "Couldn't find text in this file. If it is a scanned PDF, upload a text PDF or DOCX instead.");
  }
  successResponse(res, { data: analyzeResume(text, await getProfile()) });
});

// POST /api/profile/seen → clears "New" badges and the alert counter.
export const markSeen = asyncHandler(async (req, res) => {
  successResponse(res, { data: { lastVisitAt: await markProfileSeen() } });
});

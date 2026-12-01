// The profile that drives match scoring, keyword search and alerts.

import { apiClient, unwrap } from './client';

export async function getProfile() {
  return unwrap(await apiClient.get('/profile'));
}

/** Saves and re-scores every job. → { profile, rescored } */
export async function saveProfile(data) {
  // Re-scoring a large job table can take a while; allow more than the default timeout.
  return unwrap(await apiClient.put('/profile', data, { timeout: 120000 }));
}

/**
 * Reads a resume (PDF, DOCX or text File) and returns suggestions for the profile. Nothing is saved.
 * → { chars, name, years: { suggested, stated, fromDates, ranges }, skills: [{ name, mentions, inProfile, suggestCore }] }
 */
export async function readResume(file) {
  return unwrap(
    await apiClient.post('/profile/resume', file, {
      headers: { 'Content-Type': file.type && file.type !== 'application/json' ? file.type : 'application/octet-stream' },
      timeout: 60000,
    }),
  );
}

/** Clears the 'New' badges and the alert counter. → { lastVisitAt } */
export async function markSeen() {
  return unwrap(await apiClient.post('/profile/seen'));
}

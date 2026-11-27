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

/** Clears the 'New' badges and the alert counter. → { lastVisitAt } */
export async function markSeen() {
  return unwrap(await apiClient.post('/profile/seen'));
}

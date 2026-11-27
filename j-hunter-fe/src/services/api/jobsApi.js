// Aggregated jobs: list with filters, detail, hide/unhide, track.

import { apiClient, cleanParams, unwrap, unwrapList } from './client';

/**
 * params: { market, q, minScore, workMode, source, indiaEligibleOnly, postedWithinDays,
 *           newOnly, sort: 'score' | 'date' | 'new', page, limit }
 * → { items, total, page, pageSize, pages, counts, lastVisitAt }
 */
export async function listJobs(params = {}) {
  return unwrapList(await apiClient.get('/jobs', { params: cleanParams(params) }));
}

/** Full job including the description and its tracker card. */
export async function getJob(id) {
  return unwrap(await apiClient.get(`/jobs/${id}`));
}

export async function setJobHidden(id, hidden) {
  return unwrap(await apiClient.patch(`/jobs/${id}`, { hidden }));
}

/** Creates the job's tracker card, or moves it to `status`. Returns the card. */
export async function trackJob(id, status = 'saved') {
  return unwrap(await apiClient.post(`/jobs/${id}/track`, { status }));
}

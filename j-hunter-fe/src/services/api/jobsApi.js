// Aggregated jobs: list with filters, detail, hide/unhide, track.

import { apiClient, cleanParams, unwrap, unwrapList } from './client';

/**
 * params: { market, q, loc, minScore, workMode, source, indiaEligibleOnly, postedWithinDays, newOnly,
 *           experience: 'fits' | 'fits_stated', minSalaryLpa, onlyHidden,
 *           sort: 'score' | 'date' | 'new', page, limit }
 * → { items, total, page, pageSize, pages, counts, lastVisitAt }
 */
export async function listJobs(params = {}) {
  return unwrapList(await apiClient.get('/jobs', { params: cleanParams(params) }));
}

/** Full job including the description and its tracker card. */
export async function getJob(id) {
  return unwrap(await apiClient.get(`/jobs/${id}`));
}

/**
 * Hide: { hidden: true, reason, blockCompany?, hideTitleWord? }
 * Unhide / undo: { hidden: false, undoRules?: { company, titleWord } }
 * → { id, hidden, hiddenReason, added: { company?, titleWord? }, alsoHidden, unhidden }
 */
export async function setJobHidden(id, body) {
  return unwrap(await apiClient.patch(`/jobs/${id}`, body));
}

/** Hidden jobs per reason: { too_senior, wrong_stack, location, company, other, rule } */
export async function getHiddenSummary() {
  return unwrap(await apiClient.get('/jobs/hidden-summary'));
}

/** Creates the job's tracker card, or moves it to `status`. Returns the card. */
export async function trackJob(id, status = 'saved') {
  return unwrap(await apiClient.post(`/jobs/${id}/track`, { status }));
}

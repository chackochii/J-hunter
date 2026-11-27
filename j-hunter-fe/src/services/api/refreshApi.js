// Background refresh of the job sources.

import { apiClient, unwrap } from './client';

/**
 * opts: { sources?: [...keys], force?: bool } → { started, runId }.
 * Rejects with status 409 when a refresh is already running.
 */
export async function startRefresh(opts = {}) {
  return unwrap(await apiClient.post('/refresh', opts));
}

/** → { running: false } | { running: true, runId, total, done, active: [...keys], … } */
export async function getRefreshStatus() {
  return unwrap(await apiClient.get('/refresh/status'));
}

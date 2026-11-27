// Header counters and alerts.

import { apiClient, unwrap } from './client';

/** → { markets, total, newSinceVisit, newHighMatch, alertMinScore, lastVisitAt, applications, lastRun, recentRuns, refresh, schedule } */
export async function getStats() {
  return unwrap(await apiClient.get('/stats'));
}

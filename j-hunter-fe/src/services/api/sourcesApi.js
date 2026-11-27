// Job boards and APIs with their terms, status and job counts.

import { apiClient, unwrap } from './client';

/** → { active: [...sources], planned: [...], schedule: { cron, timezone } } */
export async function listSources() {
  return unwrap(await apiClient.get('/sources'));
}

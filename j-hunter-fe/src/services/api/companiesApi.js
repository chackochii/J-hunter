// Companies whose careers boards J-Hunter reads (Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee, Workday).

import { apiClient, unwrap } from './client';

/** → { boards: [{ key, name, boardUrl }], companies: [{ id, ats, slug, name, enabled, builtIn, jobCount }] } */
export async function listCompanies() {
  return unwrap(await apiClient.get('/companies'));
}

/**
 * Adds a company from its careers-page URL ({ url }) or from a board and id ({ ats, slug }).
 * The backend reads the board once to check it, so allow more than the default timeout.
 * → { company, check: { total, relevant, developer, sample } }
 */
export async function addCompany(body) {
  return unwrap(await apiClient.post('/companies', body, { timeout: 120000 }));
}

/** { enabled?, name? } → { company, removedJobs } */
export async function updateCompany(id, body) {
  return unwrap(await apiClient.patch(`/companies/${id}`, body));
}

/** Removes a company you added. → { id, removedJobs } */
export async function removeCompany(id) {
  return unwrap(await apiClient.delete(`/companies/${id}`));
}

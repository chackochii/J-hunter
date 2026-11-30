// Application tracker cards (Saved → Applied → Interview → Offer / Rejected).

import { apiClient, unwrap } from './client';

export async function listApplications() {
  return unwrap(await apiClient.get('/applications'));
}

/** Manual entry — a job found elsewhere. data: { title, company, location?, url?, source?, status?, notes?, … } */
export async function createApplication(data) {
  return unwrap(await apiClient.post('/applications', data));
}

export async function updateApplication(id, data) {
  return unwrap(await apiClient.patch(`/applications/${id}`, data));
}

export async function deleteApplication(id) {
  await apiClient.delete(`/applications/${id}`);
}

/** Due reminders: [{ id, title, company, status, url, kind: 'follow_up' | 'next_step', dueAt }] */
export async function listReminders() {
  return unwrap(await apiClient.get('/applications/reminders'));
}

/** action: 'done' (followed up) | 'snooze' (remind again in `days`) | 'stop' (no more reminders) */
export async function followUp(id, action, days) {
  return unwrap(await apiClient.post(`/applications/${id}/follow-up`, { action, days }));
}

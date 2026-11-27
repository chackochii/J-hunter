// Shared axios instance for j-hunter-be.
//
// Every response from the API is { success, data?, message?, errors? }. The
// helpers below unwrap that envelope and turn failures into Error objects with
// a readable message, a `status` and the field `errors` list when present.
// Components never call axios directly: they use the per-resource modules in
// this folder (jobsApi, applicationsApi, …).

import axios from 'axios';

export const apiClient = axios.create({
  // In development Vite proxies /api to the backend (see vite.config.js).
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error)),
);

export function toApiError(error) {
  if (error?.isApiError) return error;
  const status = error?.response?.status ?? null;
  const body = error?.response?.data;
  let message = body?.message;
  if (!message) {
    if (error?.code === 'ECONNABORTED') message = 'The request timed out. Please try again.';
    else if (!error?.response) message = 'Cannot reach the J-Hunter API. Is j-hunter-be running?';
    else message = error.message || `Request failed (${status})`;
  }
  const apiError = new Error(message);
  apiError.isApiError = true;
  apiError.status = status;
  apiError.errors = Array.isArray(body?.errors) ? body.errors : null;
  return apiError;
}

export function getErrorMessage(error, fallback = 'Something went wrong.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  return error.message || fallback;
}

/** Drops empty filter values ('', null, undefined, false) so they never reach the query string. */
export const cleanParams = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false));

/** Unwraps { success, data } → data. */
export const unwrap = (response) => response.data?.data;

/**
 * Unwraps a paginated list { success, data, total, page, pageSize, ...extra }
 * → { items, total, page, pageSize, ...extra }. `extra` is whatever the
 * endpoint adds across the whole list — e.g. per-bucket counts for the tabs.
 */
export const unwrapList = (response) => {
  // eslint-disable-next-line no-unused-vars
  const { success, message, data = [], total = 0, page = 1, pageSize = data.length, ...extra } = response.data || {};
  return { items: data, total, page, pageSize, ...extra };
};

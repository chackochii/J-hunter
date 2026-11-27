import { config } from '../config/env.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Remove API keys from URLs before they end up in logs or the UI. */
export function redact(url) {
  return String(url)
    .replace(/((?:app_key|app_id|api_key|apikey|key)=)[^&]+/gi, '$1***')
    .replace(/(jooble\.org\/api\/)[^/?#]+/i, '$1***');
}

export class HttpError extends Error {
  constructor(status, url, body) {
    super(`HTTP ${status} from ${redact(url)}${body ? ` — ${body.slice(0, 160)}` : ''}`);
    this.status = status;
    this.body = body;
  }
}

const retryable = (err) =>
  err.name === 'TimeoutError' ||
  err.name === 'AbortError' ||
  err.cause?.code === 'ECONNRESET' ||
  err.cause?.code === 'ETIMEDOUT' ||
  (err instanceof HttpError && (err.status === 429 || err.status >= 500));

/**
 * fetch() with a timeout, a polite User-Agent and one retry for transient failures.
 * @param {'json'|'text'} as
 */
export async function request(url, { method = 'GET', headers = {}, body, timeout = 30_000, retries = 1, as = 'json' } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(url, {
        method,
        body,
        headers: {
          'User-Agent': config.userAgent,
          Accept: as === 'json' ? 'application/json' : 'application/rss+xml, application/xml, text/xml, */*',
          ...headers,
        },
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new HttpError(res.status, url, await res.text().catch(() => ''));
      return as === 'json' ? await res.json() : await res.text();
    } catch (err) {
      if (attempt < retries && retryable(err)) {
        await sleep(1500 * (attempt + 1));
        continue;
      }
      if (err instanceof HttpError) throw err;
      throw new Error(`${err.name === 'TimeoutError' ? 'Timed out' : err.message} (${redact(url)})`);
    }
  }
}

export const getJson = (url, opts) => request(url, { ...opts, as: 'json' });
export const getText = (url, opts) => request(url, { ...opts, as: 'text' });
export const postJson = (url, data, opts = {}) =>
  request(url, {
    ...opts,
    method: 'POST',
    as: 'json',
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });

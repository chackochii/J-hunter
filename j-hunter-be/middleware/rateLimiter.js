// Rate limits for the API, per client IP address. A request over the limit gets HTTP 429 in the usual
// envelope ({ success: false, message }), with RateLimit and Retry-After headers saying when to retry.
//
//   api        every /api request          RATE_LIMIT_PER_MINUTE (300) a minute
//   refresh    POST /api/refresh           10 per 15 minutes: each one can fetch every source
//   rescore    PUT  /api/profile           30 per 10 minutes: saving re-scores every job
//   resume     POST /api/profile/resume    20 per 10 minutes: parsing a PDF / DOCX
//   boardCheck POST /api/companies         20 per 10 minutes: each one reads a careers board live
//   jobImport  POST /api/jobs/import       120 per 10 minutes: the browser extension
//
// RATE_LIMIT_ENABLED=false switches all of them off. Counts live in this process's memory: right for
// one backend process (the PM2 setup runs exactly one); several processes would each count separately.
// Behind a reverse proxy, set TRUST_PROXY so the limits apply to the real client, not to the proxy.
import { rateLimit } from 'express-rate-limit';
import { config } from '../config/env.js';
import { errorResponse } from '../utils/apiResponse.js';

const MINUTE = 60_000;

const wait = (resetTime) => {
  const s = Math.max(1, Math.ceil(((resetTime?.getTime?.() ?? Date.now() + MINUTE) - Date.now()) / 1000));
  return s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`;
};

/** A limiter: `limit` requests per `windowMs` for each client. `what` names the action in the message. */
export function createLimiter({ windowMs, limit, what, enabled = () => config.rateLimit.enabled }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => !enabled(),
    handler: (req, res) =>
      errorResponse(res, `Too many ${what}. Try again in ${wait(req.rateLimit?.resetTime)}.`, 429),
  });
}

export const limits = {
  api: createLimiter({ windowMs: MINUTE, limit: () => config.rateLimit.perMinute, what: 'requests' }),
  refresh: createLimiter({ windowMs: 15 * MINUTE, limit: 10, what: 'refreshes started' }),
  rescore: createLimiter({ windowMs: 10 * MINUTE, limit: 30, what: 'profile saves (each one re-scores every job)' }),
  resume: createLimiter({ windowMs: 10 * MINUTE, limit: 20, what: 'resume uploads' }),
  boardCheck: createLimiter({ windowMs: 10 * MINUTE, limit: 20, what: 'companies added (each one checks the careers board live)' }),
  jobImport: createLimiter({ windowMs: 10 * MINUTE, limit: 120, what: 'jobs saved from the browser' }),
};

export default limits;

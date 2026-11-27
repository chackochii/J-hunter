// Background auto-refresh: a cron job (REFRESH_CRON) plus one run shortly after boot
// (REFRESH_ON_START). Sources fetched within their own interval are skipped, so restarts are cheap.
import cron from 'node-cron';
import { config } from '../../../config/env.js';
import logger from '../../../utils/logger.js';
import { startRefresh } from './aggregatorService.js';

const run = (trigger) => startRefresh({ trigger }).catch((e) => logger.error(`[scheduler] ${e.stack ?? e.message}`));

/** Starts the schedule. Returns a function that stops it (used on shutdown). */
export function startScheduler() {
  const { cron: expr, timezone, onStart } = config.refresh;
  let task = null;
  let startupTimer = null;

  if (!cron.validate(expr)) {
    logger.warn(`[scheduler] REFRESH_CRON "${expr}" is not a valid cron expression — auto-refresh disabled`);
  } else {
    task = cron.schedule(expr, () => run('cron'), { timezone, name: 'job-refresh' });
    logger.info(`[scheduler] auto-refresh "${expr}" (${timezone})`);
  }
  if (onStart) startupTimer = setTimeout(() => run('startup'), 2000);

  return () => {
    clearTimeout(startupTimer);
    task?.stop();
  };
}

// Header counters and alerts: jobs per bucket, new since the last visit, strong
// matches, tracker counts per status, recent refresh runs and live refresh progress.
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { config } from '../../../config/env.js';
import { MARKETS } from '../../job/model/job.js';
import { getProfile } from '../../profile/service/profileService.js';
import { getRefreshStatus } from '../../refresh/service/aggregatorService.js';
import { countReminders } from '../../application/service/applicationService.js';

const { Job, Application, FetchRun } = db;

export async function getStats() {
  const profile = await getProfile();
  const visible = { hidden: false };
  const [byMarket, newSinceVisit, newHighMatch, apps, lastRun, recentRuns, reminders] = await Promise.all([
    Job.count({ where: visible, group: ['market'] }),
    Job.count({ where: { ...visible, firstSeenAt: { [Op.gt]: profile.lastVisitAt } } }),
    Job.count({ where: { ...visible, firstSeenAt: { [Op.gt]: profile.lastVisitAt }, score: { [Op.gte]: profile.alertMinScore } } }),
    Application.count({ group: ['status'] }),
    FetchRun.findOne({ where: { status: { [Op.ne]: 'running' } }, order: [['startedAt', 'DESC']] }),
    FetchRun.findAll({ order: [['startedAt', 'DESC']], limit: 10, attributes: ['id', 'trigger', 'status', 'startedAt', 'finishedAt', 'totals'] }),
    countReminders(),
  ]);

  const markets = Object.fromEntries(MARKETS.map((m) => [m, 0]));
  for (const r of byMarket) markets[r.market] = Number(r.count);

  return {
    markets,
    total: Object.values(markets).reduce((a, b) => a + b, 0),
    newSinceVisit,
    newHighMatch,
    alertMinScore: profile.alertMinScore,
    lastVisitAt: profile.lastVisitAt,
    applications: Object.fromEntries(apps.map((a) => [a.status, Number(a.count)])),
    // Tracker follow-ups and next steps that are due (see GET /api/applications/reminders)
    reminders,
    lastRun,
    recentRuns,
    refresh: getRefreshStatus(),
    schedule: { cron: config.refresh.cron, timezone: config.refresh.timezone },
  };
}

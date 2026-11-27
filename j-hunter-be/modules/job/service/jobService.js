// Job listing, filters, hide/unhide, "track" (create a tracker card) and the
// whole-table re-score that runs after every refresh and profile save.
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { httpError } from '../../../utils/httpError.js';
import { MARKETS, WORK_MODES } from '../model/job.js';
import { APPLICATION_STATUSES } from '../../application/model/application.js';
import { addTimeline } from '../../application/service/applicationService.js';
import { getProfile } from '../../profile/service/profileService.js';
import { SOURCE_BY_KEY } from '../../source/connectors/index.js';
import { buildScorer } from './scoring.js';

const { sequelize, Job, Application } = db;

const LIST_ATTRS = { exclude: ['descriptionHtml', 'descriptionText'] };
const truthy = (v) => ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());

/** Filters shared by the list and the per-market counts (everything except `market`). */
async function buildWhere(q) {
  const and = [];
  if (!truthy(q.includeHidden)) and.push({ hidden: false });

  const search = String(q.q || '').trim().slice(0, 200);
  for (const word of search.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const like = { [Op.iLike]: `%${word.replace(/[%_\\]/g, '\\$&')}%` };
    and.push({ [Op.or]: [{ title: like }, { company: like }, { location: like }, { descriptionText: like }] });
  }

  const minScore = Number.parseInt(q.minScore, 10);
  if (Number.isFinite(minScore) && minScore > 0) and.push({ score: { [Op.gte]: minScore } });

  // On-site/hybrid filter only narrows the India-office bucket (remote buckets are all remote).
  const modes = String(q.workMode || '').split(',').filter((m) => WORK_MODES.includes(m));
  if (modes.length) and.push({ [Op.or]: [{ market: { [Op.ne]: 'india_office' } }, { workMode: modes }] });

  if (q.source && SOURCE_BY_KEY[q.source]) and.push({ sources: { [Op.contains]: [{ key: q.source }] } });

  // Hide remote jobs that are explicitly restricted to other regions (e.g. "US only").
  if (truthy(q.indiaEligibleOnly)) and.push({ indiaEligible: { [Op.not]: false } });

  const days = Number.parseInt(q.postedWithinDays, 10);
  if (Number.isFinite(days) && days > 0) {
    const since = new Date(Date.now() - days * 86_400_000);
    and.push({ [Op.or]: [{ postedAt: { [Op.gte]: since } }, { postedAt: null, firstSeenAt: { [Op.gte]: since } }] });
  }

  if (truthy(q.newOnly)) {
    const profile = await getProfile();
    and.push({ firstSeenAt: { [Op.gt]: profile.lastVisitAt } });
  }
  return and;
}

/**
 * Query: market, q, minScore, workMode, source, indiaEligibleOnly, postedWithinDays, newOnly,
 * includeHidden, sort=score|date|new, page, limit.
 * Returns one page plus the per-market counts for the tab badges.
 */
export async function listJobs(q = {}) {
  const and = await buildWhere(q);
  const market = MARKETS.includes(q.market) ? q.market : null;
  const where = { [Op.and]: market ? [...and, { market }] : and };

  const limit = Math.min(Math.max(Number.parseInt(q.limit, 10) || 30, 1), 100);
  const page = Math.max(Number.parseInt(q.page, 10) || 1, 1);
  const order =
    q.sort === 'date'
      ? [['postedAt', 'DESC NULLS LAST'], ['firstSeenAt', 'DESC']]
      : q.sort === 'new'
        ? [['firstSeenAt', 'DESC'], ['score', 'DESC']]
        : [['score', 'DESC'], ['postedAt', 'DESC NULLS LAST']];

  const [{ rows, count }, perMarket, profile] = await Promise.all([
    Job.findAndCountAll({
      where,
      attributes: LIST_ATTRS,
      include: [{ model: Application, as: 'application', attributes: ['id', 'status'], required: false }],
      order,
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    }),
    Job.count({ where: { [Op.and]: and }, group: ['market'] }),
    getProfile(),
  ]);

  const counts = Object.fromEntries(MARKETS.map((m) => [m, 0]));
  for (const r of perMarket) counts[r.market] = Number(r.count);

  return {
    items: rows.map((r) => ({ ...r.toJSON(), isNew: r.firstSeenAt > profile.lastVisitAt })),
    total: count,
    page,
    pageSize: limit,
    pages: Math.max(1, Math.ceil(count / limit)),
    counts,
    lastVisitAt: profile.lastVisitAt,
  };
}

/** Full job including the sanitised description and its tracker card, if any. */
export async function getJob(id) {
  const job = await Job.findByPk(id, {
    attributes: { exclude: ['descriptionText'] },
    include: [{ model: Application, as: 'application', required: false }],
  });
  if (!job) throw httpError(404, 'Job not found');
  return job;
}

export async function setJobHidden(id, hidden) {
  const job = await Job.findByPk(id, { attributes: ['id', 'hidden'] });
  if (!job) throw httpError(404, 'Job not found');
  if (typeof hidden === 'boolean') job.hidden = hidden;
  await job.save();
  return { id: job.id, hidden: job.hidden };
}

/** Creates the job's tracker card (or moves it to `status`). Returns the card. */
export async function trackJob(id, status = 'saved') {
  const job = await Job.findByPk(id, { attributes: LIST_ATTRS });
  if (!job) throw httpError(404, 'Job not found');
  if (!APPLICATION_STATUSES.includes(status)) throw httpError(400, 'Invalid status');
  let app = await Application.findOne({ where: { jobId: job.id } });
  if (!app) {
    app = Application.build({
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      url: job.url,
      source: job.sources?.[0]?.name || job.source,
      market: job.market,
      status,
      timeline: [],
    });
  } else {
    app.status = status;
  }
  addTimeline(app, status);
  await app.save();
  return app;
}

/** Re-scores every job against `profile` in batches of 500. Returns how many were scored. */
export async function rescoreAll(profile) {
  const scorer = buildScorer(profile);
  let lastId = null;
  let count = 0;
  for (;;) {
    const rows = await Job.findAll({
      attributes: ['id', 'title', 'tags', 'descriptionText', 'excerpt', 'postedAt', 'firstSeenAt', 'location', 'market'],
      where: lastId ? { id: { [Op.gt]: lastId } } : {},
      order: [['id', 'ASC']],
      limit: 500,
      raw: true,
    });
    if (!rows.length) break;
    lastId = rows[rows.length - 1].id;
    const bind = [];
    const values = rows.map((r) => {
      const { score, details } = scorer(r);
      bind.push(r.id, score, JSON.stringify(details));
      const i = bind.length;
      return `($${i - 2}::uuid, $${i - 1}::int, $${i}::jsonb)`;
    });
    await sequelize.query(
      `UPDATE jobs AS j SET score = v.score, score_details = v.details
         FROM (VALUES ${values.join(',')}) AS v(id, score, details)
        WHERE j.id = v.id`,
      { bind },
    );
    count += rows.length;
  }
  return count;
}

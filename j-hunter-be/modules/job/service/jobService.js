// Job listing and filters, hide/unhide ("not interested because…" and the profile's hide lists),
// "track" (create a tracker card) and the whole-table re-score that runs after every refresh and
// profile save.
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { httpError } from '../../../utils/httpError.js';
import { HIDE_REASONS, MARKETS, WORK_MODES } from '../model/job.js';
import { APPLICATION_STATUSES } from '../../application/model/application.js';
import { addTimeline } from '../../application/service/applicationService.js';
import { getProfile } from '../../profile/service/profileService.js';
import { SOURCE_BY_KEY } from '../../source/connectors/index.js';
import { buildScorer } from './scoring.js';
import { salaryLpa } from './derive.js';

const { sequelize, Job, Application } = db;

const LIST_ATTRS = { exclude: ['descriptionHtml', 'descriptionText'] };
const truthy = (v) => ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());

/** Filters shared by the list and the per-market counts (everything except `market`). */
async function buildWhere(q) {
  let profile;
  const getProfileOnce = async () => (profile ??= await getProfile());
  const and = [];
  if (truthy(q.onlyHidden)) and.push({ hidden: true });
  else if (!truthy(q.includeHidden)) and.push({ hidden: false });

  const search = String(q.q || '').trim().slice(0, 200);
  for (const word of search.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const like = { [Op.iLike]: `%${word.replace(/[%_\\]/g, '\\$&')}%` };
    and.push({ [Op.or]: [{ title: like }, { company: like }, { location: like }, { descriptionText: like }] });
  }

  // Location only: "Pune", "Bengaluru", "Remote".
  const loc = String(q.loc || '').trim().slice(0, 100);
  if (loc) and.push({ location: { [Op.iLike]: `%${loc.replace(/[%_\\]/g, '\\$&')}%` } });

  const minScore = Number.parseInt(q.minScore, 10);
  if (Number.isFinite(minScore) && minScore > 0) and.push({ score: { [Op.gte]: minScore } });

  // On-site/hybrid filter only narrows the India-office bucket (remote buckets are all remote).
  const modes = String(q.workMode || '').split(',').filter((m) => WORK_MODES.includes(m));
  if (modes.length) and.push({ [Op.or]: [{ market: { [Op.ne]: 'india_office' } }, { workMode: modes }] });

  // 'import' = jobs saved with the browser extension (not a fetched source).
  if (q.source && (SOURCE_BY_KEY[q.source] || q.source === 'import')) and.push({ sources: { [Op.contains]: [{ key: q.source }] } });

  // Hide remote jobs that are explicitly restricted to other regions (e.g. "US only").
  if (truthy(q.indiaEligibleOnly)) and.push({ indiaEligible: { [Op.not]: false } });

  const days = Number.parseInt(q.postedWithinDays, 10);
  if (Number.isFinite(days) && days > 0) {
    const since = new Date(Date.now() - days * 86_400_000);
    and.push({ [Op.or]: [{ postedAt: { [Op.gte]: since } }, { postedAt: null, firstSeenAt: { [Op.gte]: since } }] });
  }

  if (truthy(q.newOnly)) {
    and.push({ firstSeenAt: { [Op.gt]: (await getProfileOnce()).lastVisitAt } });
  }

  // Experience: the stated range fits your years (one year either side), or nothing is stated.
  // 'fits_stated' leaves out the jobs that don't state a range.
  if (q.experience === 'fits' || q.experience === 'fits_stated') {
    const years = (await getProfileOnce()).yearsExperience;
    const fits = [
      { [Op.or]: [{ expMin: null }, { expMin: { [Op.lte]: years + 1 } }] },
      { [Op.or]: [{ expMax: null }, { expMax: { [Op.gte]: years - 1 } }] },
    ];
    and.push(...fits);
    if (q.experience === 'fits_stated') and.push({ expMin: { [Op.ne]: null } });
  }

  // Minimum salary in INR lakhs per year. Jobs that don't list a salary are left out.
  const minLpa = Number.parseFloat(q.minSalaryLpa);
  if (Number.isFinite(minLpa) && minLpa > 0) {
    and.push({
      [Op.or]: [{ salaryMaxLpa: { [Op.gte]: minLpa } }, { salaryMaxLpa: null, salaryMinLpa: { [Op.gte]: minLpa } }],
    });
  }
  return and;
}

/**
 * Query: market, q, loc, minScore, workMode, source, indiaEligibleOnly, postedWithinDays, newOnly,
 * experience=fits|fits_stated, minSalaryLpa, includeHidden, onlyHidden, sort=score|date|new, page, limit.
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

const sameText = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * Hide or unhide one job. PATCH /api/jobs/:id with
 *   { hidden: true, reason, blockCompany?: true, hideTitleWord?: "React Native" }
 *   { hidden: false, undoRules?: { company, titleWord } }
 * Hiding can also add a rule to your profile, which hides every matching job, now and in future
 * refreshes: all jobs from this company, or all jobs with a word in the title. The response says what
 * was added (`added`), so Undo can pass it back as `undoRules`.
 */
export async function setJobHidden(id, body = {}) {
  const { hidden } = body;
  if (typeof hidden !== 'boolean') throw httpError(400, 'hidden must be true or false');
  const job = await Job.findByPk(id, { attributes: ['id', 'company', 'hidden', 'hiddenReason', 'hiddenAt'] });
  if (!job) throw httpError(404, 'Job not found');
  const reason = HIDE_REASONS.includes(body.reason) ? body.reason : 'other';
  job.set(hidden ? { hidden: true, hiddenReason: reason, hiddenAt: new Date() } : { hidden: false, hiddenReason: null, hiddenAt: null });
  await job.save();

  const profile = await getProfile();
  let companies = [...(profile.blockedCompanies || [])];
  let words = [...(profile.hiddenTitleWords || [])];
  const added = {};
  if (hidden && body.blockCompany && job.company && job.company !== 'Unknown' && !companies.some((c) => sameText(c, job.company))) {
    companies.push(job.company);
    added.company = job.company;
  }
  const word = typeof body.hideTitleWord === 'string' ? body.hideTitleWord.trim().slice(0, 60) : '';
  if (hidden && word && !words.some((w) => sameText(w, word))) {
    words.push(word);
    added.titleWord = word;
  }
  const undo = !hidden && body.undoRules && typeof body.undoRules === 'object' ? body.undoRules : null;
  if (undo?.company) companies = companies.filter((c) => !sameText(c, undo.company));
  if (undo?.titleWord) words = words.filter((w) => !sameText(w, undo.titleWord));

  let changes = { hidden: 0, unhidden: 0 };
  if (added.company || added.titleWord || undo) {
    await profile.update({ blockedCompanies: companies, hiddenTitleWords: words });
    changes = await applyHideRules(profile);
  }
  return { id: job.id, hidden: job.hidden, hiddenReason: job.hiddenReason, added, alsoHidden: changes.hidden, unhidden: changes.unhidden };
}

/** How many jobs are hidden, per reason ('rule' = by your profile's hide lists). */
export async function hiddenSummary() {
  const rows = await Job.count({ where: { hidden: true }, group: ['hiddenReason'] });
  const out = {};
  for (const r of rows) out[r.hiddenReason || 'other'] = (out[r.hiddenReason || 'other'] || 0) + Number(r.count);
  return out;
}

const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Postgres regex for a whole word or phrase: "Go" matches "Go Developer" but not "Google". */
export function wordRegex(word) {
  const w = String(word).trim();
  const left = /^[a-z0-9]/i.test(w) ? '(^|[^[:alnum:]])' : '';
  const right = /[a-z0-9]$/i.test(w) ? '([^[:alnum:]]|$)' : '';
  return `${left}${escRx(w).replace(/\s+/g, '[\\s-]+')}${right}`;
}

/**
 * Applies the profile's hide lists: hides visible jobs from a blocked company or with a hidden word in
 * the title (hidden_reason = 'rule'), and brings back rule-hidden jobs that no longer match (after you
 * remove an entry). Jobs you hid yourself are left alone. Returns { hidden, unhidden }.
 */
export async function applyHideRules(profile) {
  const companies = (profile.blockedCompanies || []).filter((c) => String(c).trim());
  const words = (profile.hiddenTitleWords || []).filter((w) => String(w).trim());
  const bind = [];
  const match = [];
  if (companies.length) {
    bind.push(companies.map(wordRegex).join('|'));
    match.push(`company ~* $${bind.length}`);
  }
  if (words.length) {
    bind.push(words.map(wordRegex).join('|'));
    match.push(`title ~* $${bind.length}`);
  }
  const rule = match.length ? `(${match.join(' OR ')})` : 'false';
  const [, hidden] = await sequelize.query(
    `UPDATE jobs SET hidden = true, hidden_reason = 'rule', hidden_at = now() WHERE hidden = false AND ${rule}`,
    { bind, type: 'UPDATE' },
  );
  const [, unhidden] = await sequelize.query(
    `UPDATE jobs SET hidden = false, hidden_reason = NULL, hidden_at = NULL WHERE hidden_reason = 'rule' AND NOT ${rule}`,
    { bind, type: 'UPDATE' },
  );
  return { hidden: Number(hidden) || 0, unhidden: Number(unhidden) || 0 };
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

/**
 * Re-scores every job against `profile` in batches of 500, refreshes the filter columns (experience
 * range, salary in LPA) and applies the profile's hide lists. Returns how many jobs were scored.
 */
export async function rescoreAll(profile) {
  const scorer = buildScorer(profile);
  let lastId = null;
  let count = 0;
  for (;;) {
    const rows = await Job.findAll({
      attributes: [
        'id', 'title', 'tags', 'descriptionText', 'excerpt', 'postedAt', 'firstSeenAt', 'location', 'market',
        'salaryMin', 'salaryMax', 'salaryCurrency', 'salaryPeriod', 'salaryText',
      ],
      where: lastId ? { id: { [Op.gt]: lastId } } : {},
      order: [['id', 'ASC']],
      limit: 500,
      raw: true,
    });
    if (!rows.length) break;
    lastId = rows[rows.length - 1].id;
    const bind = [];
    const values = rows.map((r) => {
      const { score, exp, details } = scorer(r);
      const pay = salaryLpa(r);
      const i = bind.length;
      bind.push(r.id, score, JSON.stringify(details), exp?.min ?? null, exp?.max ?? null, pay.min, pay.max);
      return `($${i + 1}::uuid, $${i + 2}::int, $${i + 3}::jsonb, $${i + 4}::int, $${i + 5}::int, $${i + 6}::float8, $${i + 7}::float8)`;
    });
    await sequelize.query(
      `UPDATE jobs AS j
          SET score = v.score, score_details = v.details, exp_min = v.exp_min, exp_max = v.exp_max,
              salary_min_lpa = v.salary_min_lpa, salary_max_lpa = v.salary_max_lpa
         FROM (VALUES ${values.join(',')}) AS v(id, score, details, exp_min, exp_max, salary_min_lpa, salary_max_lpa)
        WHERE j.id = v.id`,
      { bind },
    );
    count += rows.length;
  }
  await applyHideRules(profile);
  return count;
}

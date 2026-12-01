// Refresh pipeline: run every source connector → normalise → classify → de-duplicate →
// score → upsert → remove stale jobs → re-score all → record the run.
import crypto from 'node:crypto';
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { config } from '../../../config/env.js';
import logger from '../../../utils/logger.js';
import { settleLimit, chunk } from '../../../utils/async.js';
import { safeHtml, htmlToText, cleanLine, makeExcerpt, toDate, num, uniq } from '../../../utils/text.js';
import { SOURCES } from '../../source/connectors/index.js';
import { classify, isTechRole, indianCity } from '../../job/service/classify.js';
import { buildScorer } from '../../job/service/scoring.js';
import { rescoreAll } from '../../job/service/jobService.js';
import { getProfile } from '../../profile/service/profileService.js';
import { enabledCompaniesByAts } from '../../company/service/companyService.js';

const { sequelize, Job, FetchRun, SourceState } = db;

const DAY = 86_400_000;

// ------------------------------------------------------------------------------------------------
// Normalisation
// ------------------------------------------------------------------------------------------------

const normTitle = (t) =>
  t
    .toLowerCase()
    .replace(/\((m|f|w|d|x)(\/(m|f|w|d|x))+\)/g, ' ')
    .replace(/\b(remote|hybrid|on[\s-]?site|wfh|work from home|india|full[\s-]?time|contract)\b/g, ' ')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
const normCompany = (c) =>
  c
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|limited|pvt|private|gmbh|corp|corporation|co|technologies|technology|labs|software)\b\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * De-duplication key. Company careers boards (Greenhouse/Lever/Ashby) use their posting id, because one
 * company often has many distinct postings with the same title. Aggregator boards use title + company
 * (+ city for office jobs) so the same job seen on several boards collapses into one card.
 */
export function fingerprintOf({ title, company, market, location, idKey }) {
  const parts = idKey
    ? ['id', idKey]
    : [normTitle(title), normCompany(company), market, market === 'india_office' ? indianCity(location || '') : ''];
  return crypto.createHash('sha1').update(parts.join('|')).digest('hex');
}

/** Raw connector output → Job row (or null if it should be dropped). */
export function normalizeJob(src, raw, now = Date.now()) {
  const title = cleanLine(raw.title, 300);
  const url = String(raw.url || '').trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  // Fetched jobs: developer roles only. A job you saved yourself (importService) is kept whatever it is.
  if (!src.keepAllRoles && !isTechRole(title)) return null;

  const cls = classify({ ...raw, title });
  if (!cls) return null;

  const postedAt = toDate(raw.postedAt);
  if (src.applyMaxAge && postedAt && now - postedAt.getTime() > config.jobs.maxAgeDays * DAY) return null;

  const company = cleanLine(raw.company, 200) || 'Unknown';
  const location = cleanLine(raw.location, 400) || (cls.workMode === 'remote' ? 'Remote' : '');
  const descriptionHtml = raw.descriptionHtml ? safeHtml(raw.descriptionHtml).slice(0, 80_000) : '';
  const descriptionText = (raw.descriptionText ? htmlToText(raw.descriptionText) : htmlToText(raw.descriptionHtml || '')).slice(0, 40_000);

  return {
    fingerprint: fingerprintOf({
      title,
      company,
      market: cls.market,
      location,
      idKey: src.dedupeById && raw.sourceJobId ? `${src.key}:${raw.sourceJobId}` : null,
    }),
    source: src.key,
    sourceJobId: raw.sourceJobId !== undefined && raw.sourceJobId !== null ? String(raw.sourceJobId).slice(0, 255) : null,
    sources: [{ key: src.key, name: raw.via || src.name, url }],
    title,
    company,
    companyLogo: /^https:\/\//i.test(raw.companyLogo || '') ? raw.companyLogo : null,
    location,
    market: cls.market,
    workMode: cls.workMode,
    indiaEligible: cls.indiaEligible,
    employmentType: cleanLine(raw.employmentType, 100) || null,
    seniority: cleanLine(raw.seniority, 100) || null,
    salaryMin: num(raw.salaryMin),
    salaryMax: num(raw.salaryMax),
    salaryCurrency: cleanLine(raw.salaryCurrency, 10) || null,
    salaryPeriod: cleanLine(raw.salaryPeriod, 20) || null,
    salaryText: cleanLine(raw.salaryText, 255) || null,
    tags: uniq((raw.tags || []).map((t) => cleanLine(t, 60))).slice(0, 15),
    excerpt: makeExcerpt(descriptionText, 280),
    descriptionHtml: descriptionHtml || null,
    descriptionText,
    url,
    postedAt,
  };
}

function mergeSources(a = [], b = []) {
  const seen = new Set();
  return [...a, ...b].filter((s) => {
    const k = `${s.key}|${s.url}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ------------------------------------------------------------------------------------------------
// Refresh runs
// ------------------------------------------------------------------------------------------------

const UPDATE_FIELDS = [
  'sources', 'title', 'company', 'companyLogo', 'location', 'workMode', 'indiaEligible', 'employmentType',
  'seniority', 'salaryMin', 'salaryMax', 'salaryCurrency', 'salaryPeriod', 'salaryText', 'tags', 'excerpt',
  'descriptionHtml', 'descriptionText', 'postedAt', 'lastSeenAt', 'score', 'scoreDetails', 'updatedAt',
];

let running = null;
let progress = null;

export function getRefreshStatus() {
  return progress ? { running: true, ...progress } : { running: false };
}

/** Starts a refresh in the background. Returns immediately. */
export async function startRefresh({ trigger = 'manual', only = null, force = false } = {}) {
  if (running) return { started: false, alreadyRunning: true, runId: progress?.runId };
  const run = await FetchRun.create({ trigger, status: 'running', startedAt: new Date() });
  const selected = SOURCES.filter((s) => !only || only.includes(s.key));
  progress = { runId: run.id, trigger, startedAt: run.startedAt, total: selected.length, done: 0, active: [] };
  running = doRefresh(run, selected, force)
    .catch(async (err) => {
      logger.error(`[refresh] failed: ${err.stack ?? err.message}`);
      await run.update({ status: 'error', error: err.message, finishedAt: new Date() }).catch(() => {});
    })
    .finally(() => {
      running = null;
      progress = null;
    });
  return { started: true, runId: run.id };
}

/** For the CLI: start and wait. */
export async function refreshAndWait(opts) {
  const res = await startRefresh(opts);
  if (running) await running;
  return FetchRun.findByPk(res.runId);
}

async function doRefresh(run, selected, force) {
  const t0 = Date.now();
  const now = new Date();
  const profile = await getProfile();
  const scorer = buildScorer(profile);
  const keywords = (profile.searchKeywords || []).length ? profile.searchKeywords : ['Full Stack'];
  const states = new Map((await SourceState.findAll()).map((s) => [s.key, s]));
  // Company careers boards read the companies that are switched on (Sources page).
  const companies = selected.some((s) => s.usesCompanies) ? await enabledCompaniesByAts() : {};
  const perSource = {};

  const results = await settleLimit(selected, config.refresh.concurrency, async (src) => {
    let state = states.get(src.key);
    if (!state) {
      state = SourceState.build({ key: src.key });
      states.set(src.key, state);
    }
    const started = Date.now();
    progress.active.push(src.key);
    try {
      if (!src.isEnabled()) {
        perSource[src.key] = {
          status: 'disabled',
          reason: src.disabledReason?.() || `Set ${src.envKeys.join(' + ')} in j-hunter-be/.env`,
        };
        await state.set({ lastStatus: 'disabled', lastError: null }).save();
        return [];
      }
      const fresh = state.lastSuccessAt && now - state.lastSuccessAt < src.minIntervalMinutes * 60_000;
      if (fresh && !force) {
        perSource[src.key] = { status: 'skipped', reason: `Fetched less than ${src.minIntervalMinutes / 60}h ago` };
        return [];
      }

      const raws = await src.fetch({ keywords, profile, companies: src.usesCompanies ? companies[src.key] || [] : undefined });
      const kept = raws.map((r) => normalizeJob(src, r, now.getTime())).filter(Boolean);
      const ms = Date.now() - started;
      perSource[src.key] = {
        status: 'ok',
        fetched: raws.length,
        kept: kept.length,
        ms,
        warnings: raws.warnings?.length ? raws.warnings : undefined,
      };
      state.set({
        lastRunAt: now,
        lastSuccessAt: now,
        lastStatus: 'ok',
        lastError: raws.warnings?.length ? `Partial: ${raws.warnings.join('; ')}`.slice(0, 2000) : null,
        lastFetched: raws.length,
        lastKept: kept.length,
        lastDurationMs: ms,
      });
      return kept;
    } catch (err) {
      perSource[src.key] = { status: 'error', error: err.message, ms: Date.now() - started };
      await state
        .set({ lastRunAt: now, lastStatus: 'error', lastError: err.message.slice(0, 2000), lastDurationMs: Date.now() - started })
        .save();
      throw err;
    } finally {
      progress.done += 1;
      progress.active = progress.active.filter((k) => k !== src.key);
    }
  });

  // --- de-duplicate within this run (keep the higher-priority source, merge links) ---
  const byFp = new Map();
  for (const job of results.filter((r) => r.ok).flatMap((r) => r.value)) {
    const prev = byFp.get(job.fingerprint);
    if (!prev) {
      byFp.set(job.fingerprint, job);
      continue;
    }
    const keep = (job.descriptionText?.length || 0) > (prev.descriptionText?.length || 0) * 1.5 ? job : prev;
    const other = keep === job ? prev : job;
    keep.sources = mergeSources(keep.sources, other.sources);
    if (keep !== prev && prev.source !== job.source) {
      // keep the original (higher priority) source as primary, but the richer description
      keep.source = prev.source;
      keep.sourceJobId = prev.sourceJobId;
      keep.url = prev.url;
    }
    byFp.set(job.fingerprint, keep);
  }
  const jobs = [...byFp.values()];

  // --- find which already exist ---
  const existing = new Map();
  for (const part of chunk(jobs.map((j) => j.fingerprint), 1000)) {
    const rows = await Job.findAll({ where: { fingerprint: part }, attributes: ['fingerprint', 'sources'], raw: true });
    for (const r of rows) existing.set(r.fingerprint, r);
  }

  // --- score + upsert ---
  const newBySource = {};
  let newCount = 0;
  let newHighMatch = 0;
  const rows = jobs.map((j) => {
    const { score, details } = scorer({ ...j, firstSeenAt: now });
    const prev = existing.get(j.fingerprint);
    if (prev) {
      j.sources = mergeSources(prev.sources, j.sources);
    } else {
      newCount += 1;
      newBySource[j.source] = (newBySource[j.source] || 0) + 1;
      if (score >= profile.alertMinScore) newHighMatch += 1;
    }
    return { ...j, score, scoreDetails: details, firstSeenAt: now, lastSeenAt: now };
  });
  for (const part of chunk(rows, 400)) {
    await Job.bulkCreate(part, { updateOnDuplicate: UPDATE_FIELDS, conflictAttributes: ['fingerprint'] });
  }

  // --- persist per-source state ---
  for (const [key, info] of Object.entries(perSource)) {
    if (info.status !== 'ok') continue;
    info.new = newBySource[key] || 0;
    await states.get(key).set({ lastNew: info.new }).save();
  }

  // --- clean-up: jobs no longer listed by a source that ran OK this time ---
  const okKeys = Object.entries(perSource).filter(([, v]) => v.status === 'ok').map(([k]) => k);
  let removed = 0;
  if (okKeys.length) {
    removed = await Job.destroy({
      where: {
        source: okKeys,
        lastSeenAt: { [Op.lt]: new Date(now.getTime() - config.jobs.staleDays * DAY) },
        id: { [Op.notIn]: sequelize.literal('(SELECT job_id FROM applications WHERE job_id IS NOT NULL)') },
      },
    });
  }

  // Jobs you saved from the browser aren't listed by any source, so they age out instead.
  removed += await Job.destroy({
    where: {
      source: 'import',
      lastSeenAt: { [Op.lt]: new Date(now.getTime() - config.jobs.maxAgeDays * DAY) },
      id: { [Op.notIn]: sequelize.literal('(SELECT job_id FROM applications WHERE job_id IS NOT NULL)') },
    },
  });

  // Re-score everything so freshness points stay current.
  await rescoreAll(profile);

  const statuses = Object.values(perSource).map((s) => s.status);
  const ran = statuses.filter((s) => s === 'ok' || s === 'error');
  const status = !ran.length
    ? 'skipped' // every source was fetched recently or needs a key
    : statuses.includes('error')
      ? statuses.includes('ok') ? 'partial' : 'error'
      : 'ok';
  const totals = { kept: jobs.length, new: newCount, newHighMatch, removed, ms: Date.now() - t0 };
  await run.update({ status, totals, perSource, finishedAt: new Date() });
  logger.info(
    `[refresh] #${run.id} ${status}: ${jobs.length} jobs (${newCount} new, ${newHighMatch} high-match, ${removed} removed) in ${Math.round(totals.ms / 1000)}s`,
  );
  return run;
}

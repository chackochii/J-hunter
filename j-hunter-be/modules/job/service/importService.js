// "Save to J-Hunter": one job you are looking at in the browser, sent by the extension (extension/).
// It goes through the same normalise → classify → score steps as a fetched job, and can create its
// tracker card in the same call.
import db from '../../../models/index.js';
import { httpError } from '../../../utils/httpError.js';
import { cleanLine } from '../../../utils/text.js';
import { APPLICATION_STATUSES } from '../../application/model/application.js';
import { createApplication } from '../../application/service/applicationService.js';
import { getProfile } from '../../profile/service/profileService.js';
import { normalizeJob } from '../../refresh/service/aggregatorService.js';
import { buildScorer } from './scoring.js';
import { salaryLpa } from './derive.js';
import { trackJob } from './jobService.js';

const { Job } = db;

/**
 * The pseudo-source of imported jobs. They are de-duplicated by title + company like the job boards,
 * so a job you saved by hand and later fetched by a source stays one card. Roles are never filtered
 * out here: you chose this job yourself.
 */
export const IMPORT_SOURCE = { key: 'import', name: 'Saved from browser', dedupeById: false, applyMaxAge: false, keepAllRoles: true };

const SITES = [
  [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)naukri\.com$/, 'Naukri'],
  [/(^|\.)indeed\.com$/, 'Indeed'],
  [/(^|\.)glassdoor\.(com|co\.in)$/, 'Glassdoor'],
  [/(^|\.)foundit\.in$/, 'foundit'],
  [/(^|\.)instahyre\.com$/, 'Instahyre'],
  [/(^|\.)cutshort\.io$/, 'Cutshort'],
  [/(^|\.)hirist\.tech$/, 'Hirist'],
  [/(^|\.)wellfound\.com$/, 'Wellfound'],
];

/** "LinkedIn" for linkedin.com, otherwise the host without "www." */
export function siteName(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return SITES.find(([rx]) => rx.test(host))?.[1] || host.replace(/^www\./, '');
  } catch {
    return 'the web';
  }
}

const TRACKING_PARAM = /^(utm_\w+|trk\w*|trackingid|refid|ref|src|source|from|fbclid|gclid|mcid|ebp|position|pagenum|lipi|eid|sid|advn|adid|vjs|tk|xkcb|xpse|camk|p|rsltid)$/i;

/**
 * The lasting link to a posting, without tracking parameters:
 *   linkedin.com/jobs/search/?currentJobId=123&…  →  https://www.linkedin.com/jobs/view/123
 *   in.indeed.com/viewjob?jk=abc&from=serp&…      →  https://in.indeed.com/viewjob?jk=abc
 */
export function cleanJobUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    return '';
  }
  if (!/^https?:$/.test(url.protocol)) return '';
  const host = url.hostname.toLowerCase();
  if (/(^|\.)linkedin\.com$/.test(host)) {
    const id = /\/jobs\/view\/(?:[^/?#]*-)?(\d+)/.exec(url.pathname)?.[1] || url.searchParams.get('currentJobId');
    if (id && /^\d+$/.test(id)) return `https://www.linkedin.com/jobs/view/${id}`;
  }
  if (/(^|\.)indeed\.com$/.test(host)) {
    const jk = url.searchParams.get('jk') || url.searchParams.get('vjk');
    if (jk) return `${url.origin}/viewjob?jk=${encodeURIComponent(jk)}`;
  }
  for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  url.hash = '';
  return url.toString();
}

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * POST /api/jobs/import
 *   { title, url, company?, location?, descriptionHtml?, descriptionText?, remote?, workMode?,
 *     salaryText?, employmentType?, postedAt?, track?: 'saved' | 'applied' | … }
 * Returns { job, application, created, note }. `job` is null for a job J-Hunter doesn't list (on-site
 * outside India): with `track` it still becomes a tracker card, without it the request is refused.
 */
export async function importJob(body = {}) {
  const title = cleanLine(body.title, 300);
  const url = cleanJobUrl(body.url);
  if (!title) throw httpError(400, 'title is required');
  if (!url) throw httpError(400, 'url must be the http(s) address of the job posting');
  const track = body.track ? String(body.track) : null;
  if (track && !APPLICATION_STATUSES.includes(track)) throw httpError(400, 'Invalid tracker status');

  const site = siteName(url);
  const raw = {
    title,
    url,
    company: text(body.company, 300),
    location: text(body.location, 500),
    eligibilityText: text(body.location, 500),
    descriptionHtml: text(body.descriptionHtml, 200_000),
    descriptionText: text(body.descriptionText, 100_000),
    remote: typeof body.remote === 'boolean' ? body.remote : null,
    workMode: ['remote', 'hybrid', 'onsite'].includes(body.workMode) ? body.workMode : null,
    salaryText: text(body.salaryText, 255),
    employmentType: text(body.employmentType, 100),
    postedAt: body.postedAt || null,
    via: `${site} (saved from browser)`,
  };

  const now = new Date();
  const row = normalizeJob(IMPORT_SOURCE, raw, now.getTime());
  if (!row) {
    // Not remote and not in India: it has no bucket on the Jobs page, but the tracker takes any job.
    if (!track) {
      throw httpError(422, "This looks like an on-site job outside India, which J-Hunter doesn't list. Save it to the tracker instead.");
    }
    const application = await createApplication({
      title,
      company: cleanLine(raw.company, 200) || 'Unknown',
      location: cleanLine(raw.location, 400),
      url,
      source: site,
      status: track,
    });
    return { job: null, application, created: true, note: 'On-site outside India: saved to the tracker only.' };
  }

  const profile = await getProfile();
  const { score, exp, details } = buildScorer(profile)({ ...row, firstSeenAt: now });
  const pay = salaryLpa(row);
  const derived = { score, scoreDetails: details, expMin: exp?.min ?? null, expMax: exp?.max ?? null, salaryMinLpa: pay.min, salaryMaxLpa: pay.max };

  let job = await Job.findOne({ where: { fingerprint: row.fingerprint } });
  const created = !job;
  if (job) {
    // Already known (fetched by a source, or saved before): add this link, keep the richer description.
    const sources = [...(job.sources || [])];
    if (!sources.some((s) => s.url === url)) sources.push(...row.sources);
    const richer = (row.descriptionText?.length || 0) > (job.descriptionText?.length || 0) * 1.2;
    job.set({
      sources,
      lastSeenAt: now,
      ...(richer ? { descriptionHtml: row.descriptionHtml, descriptionText: row.descriptionText, excerpt: row.excerpt, tags: row.tags, ...derived } : {}),
      // Saving a job again brings it back if it was hidden.
      hidden: false,
      hiddenReason: null,
      hiddenAt: null,
    });
    await job.save();
  } else {
    job = await Job.create({ ...row, ...derived, firstSeenAt: now, lastSeenAt: now });
  }

  const application = track ? await trackJob(job.id, track) : null;
  return {
    job: {
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      market: job.market,
      workMode: job.workMode,
      score: job.score,
      reasons: job.scoreDetails?.reasons || [],
    },
    application,
    created,
    note: created ? null : 'Already in J-Hunter: updated.',
  };
}

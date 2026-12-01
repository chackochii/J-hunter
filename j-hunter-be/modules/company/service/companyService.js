// The companies whose careers boards J-Hunter reads: the built-in list (config/companies.js) plus the
// ones you add on the Sources page. Adding one checks the board live before saving it.
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { COMPANY_BOARDS } from '../../../config/companies.js';
import { httpError } from '../../../utils/httpError.js';
import { COMPANY_ATS, SOURCE_BY_KEY } from '../../source/connectors/index.js';
import { isTechRole } from '../../job/service/classify.js';
import { getProfile } from '../../profile/service/profileService.js';

const { sequelize, Company, Job } = db;

const SIMPLE_SLUG = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
// What a valid company id looks like per board. Ids go into request URLs, so nothing else is accepted.
const SLUG_RX = {
  greenhouse: SIMPLE_SLUG,
  lever: SIMPLE_SLUG,
  ashby: /^[A-Za-z0-9][A-Za-z0-9_.%-]{0,99}$/,
  smartrecruiters: SIMPLE_SLUG,
  recruitee: /^[a-z0-9][a-z0-9-]{0,62}$/,
  workday: /^[a-z0-9_-]{1,60}\.wd\d{1,3}\/[A-Za-z0-9_-]{1,100}$/,
};

const boardName = (src) => src.name.replace(/ company boards$/, '');

/**
 * Works out the board and the company id from a careers-page URL, e.g.
 *   https://boards.greenhouse.io/stripe/jobs/123          → { ats: 'greenhouse', slug: 'stripe' }
 *   https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/…
 *                                                         → { ats: 'workday', slug: 'nvidia.wd5/NVIDIAExternalCareerSite' }
 * Returns null when the URL isn't one of the boards J-Hunter reads.
 */
export function parseBoardUrl(input) {
  const text = String(input ?? '').trim();
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);
  const seg = segments[0] || '';
  const out = (ats, slug) => (slug && SLUG_RX[ats].test(slug) ? { ats, slug } : null);

  if (/^(boards|job-boards)(\.eu)?\.greenhouse\.io$/.test(host)) {
    // Embedded boards: boards.greenhouse.io/embed/job_board?for=<slug>
    return out('greenhouse', seg === 'embed' ? url.searchParams.get('for') : seg);
  }
  if (/^jobs(\.eu)?\.lever\.co$/.test(host)) return out('lever', seg);
  if (host === 'jobs.ashbyhq.com') return out('ashby', seg);
  if (/^(jobs|careers)\.smartrecruiters\.com$/.test(host)) return out('smartrecruiters', seg);
  let m = /^([a-z0-9-]+)\.recruitee\.com$/.exec(host);
  if (m) return out('recruitee', m[1]);
  m = /^([a-z0-9_-]+)\.(wd\d{1,3})\.myworkdayjobs\.com$/.exec(host);
  if (m) {
    // Skip the language part of the path: /en-US/<site>/job/…
    const site = segments.find((s) => !/^[a-z]{2}(-[A-Za-z]{2})?$/.test(s));
    return out('workday', site ? `${m[1]}.${m[2]}/${site}` : null);
  }
  return null;
}

/** "nvidia.wd5/NVIDIAExternalCareerSite" → "Nvidia", "pocket-fm" → "Pocket Fm": a name when the board gives none. */
export function nameFromSlug(slug) {
  return String(slug)
    .split(/[./]/)[0]
    .replace(/[-_]+/g, ' ')
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .trim();
}

// --- seeding -------------------------------------------------------------------------------------

let seeded = null;

/** Copies config/companies.js into the table once per process (new entries only). */
export function ensureSeeded() {
  seeded ??= (async () => {
    const rows = Object.entries(COMPANY_BOARDS).flatMap(([ats, list]) =>
      list.map((c) => ({ ats, slug: c.slug, name: c.name, enabled: true, builtIn: true })),
    );
    await Company.bulkCreate(rows, { ignoreDuplicates: true });
  })().catch((err) => {
    seeded = null;
    throw err;
  });
  return seeded;
}

// --- reading -------------------------------------------------------------------------------------

/** Enabled companies per board key, for a refresh: { greenhouse: [{ slug, name }], … }. */
export async function enabledCompaniesByAts() {
  await ensureSeeded();
  const rows = await Company.findAll({ where: { enabled: true }, attributes: ['ats', 'slug', 'name'], order: [['name', 'ASC']], raw: true });
  const out = Object.fromEntries(COMPANY_ATS.map((s) => [s.key, []]));
  for (const r of rows) out[r.ats]?.push({ slug: r.slug, name: r.name });
  return out;
}

/** Everything the manager on the Sources page shows: the boards, and every company with its job count. */
export async function listCompanies() {
  await ensureSeeded();
  const [rows, counts] = await Promise.all([
    Company.findAll({ order: [['name', 'ASC']] }),
    // Visible jobs per company: source_job_id is "<slug>:<posting id>".
    sequelize.query(
      `SELECT c.id, COUNT(j.id)::int AS count
         FROM companies c
         JOIN jobs j ON j.source = c.ats AND j.hidden = false AND starts_with(j.source_job_id, c.slug || ':')
        GROUP BY c.id`,
      { type: 'SELECT' },
    ),
  ]);
  const countBy = Object.fromEntries(counts.map((c) => [c.id, c.count]));
  return {
    boards: COMPANY_ATS.map((s) => ({ key: s.key, name: boardName(s), boardUrl: s.boardUrl })),
    companies: rows.map((r) => ({ ...r.toJSON(), jobCount: countBy[r.id] || 0 })),
  };
}

// --- changing ------------------------------------------------------------------------------------

/** Removes a company's jobs right away (a refresh would only drop them after JOB_STALE_DAYS). Tracked jobs stay. */
async function removeJobsOf(company) {
  return Job.destroy({
    where: {
      source: company.ats,
      sourceJobId: { [Op.startsWith]: `${company.slug}:` },
      id: { [Op.notIn]: sequelize.literal('(SELECT job_id FROM applications WHERE job_id IS NOT NULL)') },
    },
  });
}

/**
 * Adds a company: POST /api/companies { url } or { ats, slug }, with an optional { name }.
 * The board is read once first, so a wrong id is refused with a clear message, and the answer says how
 * many of its open roles are relevant (in India, or remote and open to India).
 */
export async function addCompany(body = {}) {
  let ref = null;
  if (body.url) {
    ref = parseBoardUrl(body.url);
    if (!ref) {
      throw httpError(
        400,
        "That isn't a careers page J-Hunter can read. It reads Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee and Workday boards.",
      );
    }
  } else {
    const ats = String(body.ats || '').trim().toLowerCase();
    const slug = String(body.slug || '').trim();
    if (!SLUG_RX[ats]) throw httpError(400, 'Choose which board the company uses, or paste its careers-page URL');
    if (!SLUG_RX[ats].test(slug)) {
      throw httpError(400, `"${slug}" isn't a valid company id for ${boardName(SOURCE_BY_KEY[ats])} (expected ${SOURCE_BY_KEY[ats].boardUrl})`);
    }
    ref = { ats, slug };
  }

  await ensureSeeded();
  const all = await Company.findAll({ where: { ats: ref.ats }, attributes: ['id', 'slug', 'name'], raw: true });
  const dup = all.find((c) => c.slug.toLowerCase() === ref.slug.toLowerCase());
  if (dup) throw httpError(409, `${dup.name} is already in your list`);

  const src = SOURCE_BY_KEY[ref.ats];
  const typedName = String(body.name || '').trim().slice(0, 120);
  const profile = await getProfile();
  let jobs;
  try {
    jobs = await src.fetchCompany(
      { slug: ref.slug, name: typedName || nameFromSlug(ref.slug) },
      { check: true, keywords: profile.searchKeywords || [] },
    );
  } catch (err) {
    if ([400, 404, 422].includes(err.status)) {
      throw httpError(400, `No ${boardName(src)} board found for "${ref.slug}". Check the id in the careers-page URL (${src.boardUrl}).`);
    }
    throw httpError(502, `Couldn't reach the board to check it: ${err.message}`);
  }

  const total = jobs.total ?? jobs.length;
  const developer = jobs.filter((j) => isTechRole(j.title || ''));
  const company = await Company.create({
    ats: ref.ats,
    slug: ref.slug,
    name: typedName || String(jobs.companyName || '').trim().slice(0, 120) || nameFromSlug(ref.slug),
    enabled: true,
    builtIn: false,
    checkedAt: new Date(),
    checkedTotal: total,
    checkedRelevant: jobs.length,
  });
  return {
    company,
    // What the board has right now. `relevant` = in India, or remote and not restricted elsewhere.
    check: { total, relevant: jobs.length, developer: developer.length, sample: developer.slice(0, 3).map((j) => j.title) },
  };
}

/** PATCH /api/companies/:id { enabled?, name? }. Switching a company off removes its jobs now. */
export async function updateCompany(id, body = {}) {
  const company = await Company.findByPk(id);
  if (!company) throw httpError(404, 'Company not found');
  if (typeof body.enabled === 'boolean') company.enabled = body.enabled;
  if (typeof body.name === 'string' && body.name.trim()) company.name = body.name.trim().slice(0, 120);
  await company.save();
  const removedJobs = company.enabled ? 0 : await removeJobsOf(company);
  return { company, removedJobs };
}

/** DELETE /api/companies/:id. Built-in companies can only be switched off. */
export async function removeCompany(id) {
  const company = await Company.findByPk(id);
  if (!company) throw httpError(404, 'Company not found');
  if (company.builtIn) throw httpError(400, `${company.name} is a built-in company. Switch it off instead.`);
  const removedJobs = await removeJobsOf(company);
  await company.destroy();
  return { id: company.id, removedJobs };
}

/**
 * Instahyre, Cutshort and Wellfound: India tech-hiring sites with no public jobs API, read from the
 * job pages they serve to anyone who isn't logged in.
 *
 * UNOFFICIAL, like the LinkedIn / Naukri / Indeed / Glassdoor crawlers: on only with ENABLE_SCRAPERS=true
 * (INDIA_BOARD_SITES picks which). Guardrails:
 *   - only pages the site's robots.txt allows (checked every 12 h; Crawl-delay honoured), logged out,
 *     with J-Hunter's own user agent: nothing pretends to be a browser
 *   - each site at most every 12 h (INDIA_BOARD_INTERVAL_MINUTES, never under 6 h), 3–4 pages a run,
 *     a few seconds between requests
 *   - a block (HTTP 403 / 429) or a bot check stops that site for this run, with no retries
 *
 * Not connected, by design: foundit refuses every request from J-Hunter (Akamai bot protection), and
 * Hirist's public pages carry no jobs (they load from a private API in the browser). Wellfound's job
 * pages sit behind a Cloudflare check, so Wellfound jobs come from its role pages only, without the
 * description. Use the browser extension for any of these.
 */
import { config } from '../../../config/env.js';
import { HttpError, request, sleep } from '../../../utils/http.js';
import { assertRobotsAllow } from '../../../utils/robots.js';
import { isIndiaText, isTechRole } from '../../job/service/classify.js';
import { catalogId } from '../../job/service/skills.js';
import { rotate } from './scraper.js';

const MARKETS = ['india_office', 'remote_india', 'remote_global'];
const DETAIL_CAP = 20; // job pages fetched per Instahyre run (for descriptions); the rest keep listing data

// ------------------------------------------------------------------------------------------------
// Shared: polite page loading
// ------------------------------------------------------------------------------------------------

class Blocked extends Error {}

/** Reads one page or JSON document, after checking robots.txt. Throws Blocked when the site refuses. */
async function load(url, { json = false, pauseMs = 0 } = {}) {
  const delay = await assertRobotsAllow(url);
  if (pauseMs || delay) await sleep(Math.max(pauseMs, delay));
  try {
    return await request(url, {
      as: json ? 'json' : 'text',
      headers: { Accept: json ? 'application/json' : 'text/html' },
      retries: 0,
      timeout: 30_000,
    });
  } catch (err) {
    if (err instanceof HttpError && (err.status === 403 || err.status === 429)) {
      throw new Blocked(`${new URL(url).hostname} refused the request (HTTP ${err.status}). J-Hunter waits for the next run instead of retrying.`);
    }
    throw err;
  }
}

/** A Cloudflare / bot-check page instead of the real one. */
export const isBotCheck = (html) =>
  /<title>\s*Just a moment|cf-chl-|challenge-platform\/h\//i.test(html) && !html.includes('__NEXT_DATA__');

/** The JSON a Next.js page embeds for its first render, or null. */
export function nextData(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** The page's schema.org JobPosting (JSON-LD), or null. */
export function jsonLdJobPosting(html) {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const all = [].concat(data, data?.['@graph'] || []);
    const job = all.find((d) => d && (d['@type'] === 'JobPosting' || [].concat(d['@type'] || []).includes('JobPosting')));
    if (job) return job;
  }
  return null;
}

const EMPLOYMENT = { full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', internship: 'Internship', freelance: 'Freelance' };
const employment = (v) => EMPLOYMENT[String(v || '').toLowerCase()] || null;

/** Runs `pages` one after another; a block ends the run for this site, other errors become warnings. */
async function eachPage(pages, fn) {
  const jobs = [];
  const warnings = [];
  for (const [i, page] of pages.entries()) {
    try {
      jobs.push(...(await fn(page, i)));
    } catch (err) {
      if (err instanceof Blocked) {
        if (!jobs.length) throw err;
        warnings.push(err.message);
        break;
      }
      warnings.push(`${page.label}: ${err.message}`);
    }
  }
  if (!jobs.length && warnings.length) throw new Error(warnings.join('; '));
  jobs.warnings = warnings;
  return jobs;
}

const common = (site) => ({
  type: 'Public job pages (unofficial)',
  markets: MARKETS,
  minIntervalMinutes: config.indiaBoards.intervalMinutes,
  usesKeywords: true,
  requiresKey: true,
  envKeys: ['ENABLE_SCRAPERS'],
  unofficial: true,
  // Same job on several sites → one card (title + company), like the other crawlers.
  dedupeById: false,
  setupHint: `Set ENABLE_SCRAPERS=true in j-hunter-be/.env and restart the backend. INDIA_BOARD_SITES chooses which of instahyre, cutshort and wellfound are read.`,
  isEnabled: () => config.scraper.enabled && config.indiaBoards.sites.includes(site),
  disabledReason: () =>
    config.scraper.enabled
      ? `Not in INDIA_BOARD_SITES (${config.indiaBoards.sites.join(', ') || 'empty'})`
      : 'Set ENABLE_SCRAPERS=true in j-hunter-be/.env',
});

/** "Python developer" → "Python": the skill part of a search keyword. */
const skillOf = (kw) => String(kw).replace(/\b(developer|engineer|programmer|jobs?)\b/gi, '').trim() || String(kw).trim();

// ------------------------------------------------------------------------------------------------
// Instahyre: the job search its site uses (robots.txt allows every path), then job pages for details
// ------------------------------------------------------------------------------------------------

const INSTAHYRE = 'https://www.instahyre.com';

/** One Instahyre search result → J-Hunter raw job (no description yet). */
export function mapInstahyre(o) {
  const places = String(o.locations || '').split(',').map((s) => s.trim()).filter(Boolean);
  const wfh = places.some((p) => /work from home|remote/i.test(p));
  const offices = places.filter((p) => !/work from home|remote/i.test(p));
  return {
    sourceJobId: String(o.id),
    title: o.title || o.candidate_title,
    company: o.employer?.company_name,
    companyLogo: o.employer?.profile_image_src,
    location: wfh ? ['Remote (India)', ...offices].join(' / ') : offices.join(' / '),
    // Instahyre hires for India: its work-from-home roles are for people in India.
    eligibilityText: wfh ? 'India' : offices.join(' / '),
    country: wfh || isIndiaText(offices.join(' ')) ? 'India' : '',
    remote: wfh ? true : null,
    tags: o.keywords || [],
    url: o.public_url,
    via: 'Instahyre',
  };
}

/** Adds the job page's JobPosting data (description, date, country) to a mapped Instahyre job. */
export function withInstahyreDetail(job, posting) {
  if (!posting) return job;
  const countries = [].concat(posting.jobLocation || []).map((l) => l?.address?.addressCountry).filter(Boolean);
  const description = String(posting.description || '').replace(/<\/?(html|body)>/gi, '');
  return {
    ...job,
    descriptionHtml: description,
    postedAt: posting.datePosted || null,
    employmentType: String(posting.employmentType || '').replace(/_/g, '-').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) || null,
    country: job.country || (countries.some((c) => /india/i.test(c)) ? 'India' : ''),
  };
}

const instahyreDetail = new Map(); // job id → JobPosting (kept while the server runs)

export const instahyre = {
  key: 'instahyre',
  name: 'Instahyre (public pages)',
  website: 'https://www.instahyre.com',
  endpoint: `${INSTAHYRE}/api/v1/job_search?skills=<keyword>&years=<your years>\n${INSTAHYRE}/job-<id>-… (job pages, for descriptions)`,
  ...common('instahyre'),
  terms:
    "Unofficial. Instahyre has no public jobs API; J-Hunter reads the job search its own site uses (robots.txt allows it), logged out, 3 searches every 12 h, plus up to 20 job pages for descriptions. Personal use only. Links open on instahyre.com.",
  async fetch({ keywords, profile }) {
    const years = Number(profile?.yearsExperience) || 0;
    const skills = [...new Set(keywords.map(skillOf))];
    const pages = rotate(skills, 3).map((skill) => ({
      label: `"${skill}"`,
      url: `${INSTAHYRE}/api/v1/job_search?${new URLSearchParams({ skills: skill, years: String(years), job_type: '0', limit: '35', offset: '0' })}`,
    }));

    const seen = new Set();
    const jobs = await eachPage(pages, async (p, i) => {
      const data = await load(p.url, { json: true, pauseMs: i ? 3000 : 0 });
      return (data.objects || []).filter((o) => o?.id && !seen.has(o.id) && seen.add(o.id)).map(mapInstahyre);
    });

    // Descriptions: the developer roles first, a capped number per run, from each job's public page.
    const wanted = jobs.filter((j) => isTechRole(j.title || '') && j.url?.startsWith(INSTAHYRE)).slice(0, DETAIL_CAP);
    for (const job of wanted) {
      if (!instahyreDetail.has(job.sourceJobId)) {
        try {
          const html = await load(job.url, { pauseMs: 1500 });
          instahyreDetail.set(job.sourceJobId, jsonLdJobPosting(html));
        } catch (err) {
          if (err instanceof Blocked) {
            jobs.warnings.push(err.message);
            break;
          }
          instahyreDetail.set(job.sourceJobId, null);
        }
      }
      Object.assign(job, withInstahyreDetail(job, instahyreDetail.get(job.sourceJobId)));
    }
    return jobs;
  },
};

// ------------------------------------------------------------------------------------------------
// Cutshort: its public "<skill> jobs" pages (50 jobs each, with descriptions)
// ------------------------------------------------------------------------------------------------

const CUTSHORT = 'https://cutshort.io';
// Cutshort's page names for common skills (checked 2 Dec 2026). Others are guessed from the keyword.
const CUTSHORT_SLUG = { 'node.js': 'nodejs', react: 'reactjs', python: 'python', fastapi: 'python', django: 'python', mern: 'mern-stack', 'next.js': 'reactjs', express: 'nodejs' };

const CUTSHORT_KNOWN = new Set(Object.values(CUTSHORT_SLUG));

/** Cutshort's page name for a keyword, or null when it has none ("Full Stack" isn't a Cutshort page). */
export function cutshortSlug(keyword) {
  const skill = skillOf(keyword);
  if (/^full[\s-]?stack$/i.test(skill)) return null;
  const id = catalogId(skill);
  if (id && CUTSHORT_SLUG[id]) return CUTSHORT_SLUG[id];
  return skill.toLowerCase().replace(/\+/g, 'plus').replace(/#/g, 'sharp').replace(/[^a-z0-9]+/g, '') || null;
}

/** The jobs in a Cutshort listing page's embedded data. */
export function cutshortJobs(data) {
  for (const q of data?.props?.pageProps?.dehydratedState?.queries || []) {
    const jobs = q?.state?.data?.data?.pageData?.jobs;
    if (Array.isArray(jobs)) return jobs;
  }
  return [];
}

/** One Cutshort job → J-Hunter raw job. */
export function mapCutshort(j) {
  const places = (j.locations || []).filter(Boolean);
  const remote = /remote_only|remote_okay/.test(j.remoteType || '');
  const exp = j.expRange && Number.isFinite(j.expRange.min)
    ? `<p>Experience: ${j.expRange.min}${Number.isFinite(j.expRange.max) ? ` - ${j.expRange.max}` : '+'} years</p>`
    : '';
  const salary = j.salaryRange || {};
  const indian = !places.length || isIndiaText(places.join(' '));
  return {
    sourceJobId: String(j._id),
    title: j.headline,
    company: j.companyDetails?.name || j.companyId?.name,
    companyLogo: j.companyDetails?.logo || j.companyId?.logo,
    location: [remote ? (j.remoteType === 'remote_only' ? 'Remote (India)' : 'Remote OK') : '', ...places].filter(Boolean).join(' / '),
    eligibilityText: indian ? [...places, 'India'].join(' / ') : places.join(' / '),
    country: indian ? 'India' : '',
    remote: j.remoteType === 'remote_only' ? true : remote ? true : null,
    workMode: j.remoteType === 'remote_only' ? 'remote' : null,
    employmentType: employment(j.roleTypes?.[0]),
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency || null,
    salaryPeriod: salary.min || salary.max ? 'year' : null,
    tags: j.allSkills || [],
    descriptionHtml: `${exp}${j.sanitizedComment || ''}`,
    url: j.publicUrl,
    via: 'Cutshort',
  };
}

export const cutshort = {
  key: 'cutshort',
  name: 'Cutshort (public pages)',
  website: 'https://cutshort.io/jobs',
  endpoint: `${CUTSHORT}/jobs/<skill>-jobs and /jobs/remote-<skill>-jobs (public listing pages)`,
  ...common('cutshort'),
  terms:
    "Unofficial. Cutshort's public API is for recruiters; J-Hunter reads its public \"<skill> jobs\" pages (robots.txt allows them), logged out, up to 4 pages every 12 h. Personal use only. Links open on cutshort.io.",
  async fetch({ keywords }) {
    const slugs = [...new Set(keywords.map(cutshortSlug).filter(Boolean))];
    const picked = rotate(slugs, 3);
    // The remote page of a skill Cutshort is known to have a page for.
    const remote = picked.find((s) => CUTSHORT_KNOWN.has(s)) || slugs.find((s) => CUTSHORT_KNOWN.has(s));
    const pages = [
      ...picked.map((s) => ({ label: `${s} jobs`, url: `${CUTSHORT}/jobs/${s}-jobs` })),
      ...(remote ? [{ label: `remote ${remote} jobs`, url: `${CUTSHORT}/jobs/remote-${remote}-jobs` }] : []),
    ];
    const seen = new Set();
    return eachPage(pages, async (p, i) => {
      const html = await load(p.url, { pauseMs: i ? 3000 : 0 });
      if (isBotCheck(html)) throw new Blocked('Cutshort served a bot check instead of the page. J-Hunter waits for the next run.');
      const list = cutshortJobs(nextData(html));
      if (!list.length) throw new Error(`Cutshort has no job list at ${new URL(p.url).pathname}`);
      return list.filter((j) => j?._id && !seen.has(j._id) && seen.add(j._id)).map(mapCutshort);
    });
  },
};

// ------------------------------------------------------------------------------------------------
// Wellfound: its public role pages (India and remote). Job pages are behind a bot check: not read.
// ------------------------------------------------------------------------------------------------

const WELLFOUND = 'https://wellfound.com';

/** Wellfound role pages for your titles and keywords: full-stack-engineer, backend-engineer… */
export function wellfoundRoles(words = []) {
  const roles = [];
  const add = (r) => !roles.includes(r) && roles.push(r);
  for (const w of words.map((x) => String(x).toLowerCase())) {
    if (/full[\s-]?stack|mern/.test(w)) add('full-stack-engineer');
    else if (/back[\s-]?end|node|python|fastapi|django|express/.test(w)) add('backend-engineer');
    else if (/front[\s-]?end|react|next|javascript|typescript/.test(w)) add('frontend-engineer');
    else if (/software|sde|developer|engineer/.test(w)) add('software-engineer');
  }
  return roles.length ? roles : ['software-engineer'];
}

/** The jobs on a Wellfound role page, from its embedded data, each with its company. */
export function wellfoundJobs(data) {
  const store = data?.props?.pageProps?.apolloState?.data || {};
  const companyOf = {};
  for (const v of Object.values(store)) {
    if (v?.__typename !== 'StartupResult') continue;
    for (const ref of [...(v.highlightedJobListings || []), ...(v.jobListings || [])]) {
      if (ref?.__ref) companyOf[ref.__ref] = v;
    }
  }
  return Object.entries(store)
    .filter(([, v]) => v?.__typename === 'JobListingSearchResult')
    .map(([key, v]) => ({ job: v, company: companyOf[key] || null }));
}

/** One Wellfound listing → J-Hunter raw job (title-level data: the job page isn't read). */
export function mapWellfound({ job: j, company: c }) {
  const places = [...new Set(j.locationNames || [])];
  const accepted = j.acceptedRemoteLocationNames || [];
  const exp = Number.isFinite(j.yearsExperienceMin)
    ? `Experience: ${j.yearsExperienceMin}${Number.isFinite(j.yearsExperienceMax) ? ` - ${j.yearsExperienceMax}` : '+'} years`
    : '';
  return {
    sourceJobId: String(j.id),
    title: j.title,
    company: c?.name,
    companyLogo: c?.logoUrl,
    location: [j.remote ? 'Remote' : '', ...places].filter(Boolean).join(' / '),
    eligibilityText: [...accepted, ...places].join(' / '),
    remote: j.remote ? true : null,
    employmentType: employment(String(j.jobType || '').replace('-', '_')),
    salaryText: j.compensation || null,
    tags: [j.primaryRoleTitle, c?.highConcept].filter(Boolean),
    descriptionText: exp,
    postedAt: j.liveStartAt || null,
    url: `${WELLFOUND}/jobs/${j.id}-${j.slug}`,
    via: 'Wellfound',
  };
}

export const wellfound = {
  key: 'wellfound',
  name: 'Wellfound (public pages)',
  website: 'https://wellfound.com/jobs',
  endpoint: `${WELLFOUND}/role/l/<role>/india and /role/r/<role> (public role pages)`,
  ...common('wellfound'),
  terms:
    "Unofficial. Wellfound has no public jobs API; J-Hunter reads its public role pages (robots.txt allows them), logged out, 3 pages every 12 h. Its job pages are behind a bot check, so they aren't read: jobs come without a description and are scored on the title. Personal use only. Links open on wellfound.com.",
  async fetch({ keywords, profile }) {
    const roles = wellfoundRoles([...(profile?.preferredTitles || []), ...keywords]);
    const all = roles.flatMap((r) => [
      { label: `${r} (India)`, url: `${WELLFOUND}/role/l/${r}/india` },
      { label: `${r} (remote)`, url: `${WELLFOUND}/role/r/${r}` },
    ]);
    const seen = new Set();
    return eachPage(rotate(all, 3), async (p, i) => {
      const html = await load(p.url, { pauseMs: i ? 4000 : 0 });
      if (isBotCheck(html)) throw new Blocked('Wellfound served a bot check (Cloudflare) instead of the page. J-Hunter waits for the next run and does not try to get past it.');
      const data = nextData(html);
      if (!data) throw new Error(`Wellfound's page at ${new URL(p.url).pathname} had no job data`);
      return wellfoundJobs(data).filter(({ job }) => job?.id && !seen.has(job.id) && seen.add(job.id)).map(mapWellfound);
    });
  },
};

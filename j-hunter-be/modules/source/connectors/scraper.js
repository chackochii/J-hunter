/**
 * Crawler sources: LinkedIn, Naukri, Indeed and Glassdoor, read through the local scraper-service
 * (J-hunter/scraper-service: Python + FastAPI + the open-source JobSpy library).
 *
 * UNOFFICIAL. These sites have no public jobs API and their terms forbid scraping, so this is off unless
 * ENABLE_SCRAPERS=true and SCRAPER_SERVICE_URL are set in j-hunter-be/.env. Guardrails:
 *   - logged-out public search only (no accounts or cookies), for personal use
 *   - each site at most every 12 h (SCRAPER_INTERVAL_MINUTES, never under 6 h), a few searches per run,
 *     ≤ 50 results per search, and a 5–10 s pause between searches (20–30 s for LinkedIn)
 *   - when a site blocks a request, the service pauses that site and this run stops for it. No retries,
 *     proxies or captcha solving.
 */
import { config } from '../../../config/env.js';
import { getJson, HttpError, sleep } from '../../../utils/http.js';

const SITES = [
  {
    key: 'linkedin',
    name: 'LinkedIn Jobs',
    label: 'LinkedIn',
    website: 'https://www.linkedin.com/jobs',
    reads: 'linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings (public logged-out search) + job pages',
    // LinkedIn throttles logged-out traffic quickly, so it gets longer pauses between searches, and no
    // separate remote-only search: in testing that 4th search was blocked every run, which paused
    // LinkedIn for an hour. Remote LinkedIn jobs still come in through the keyword searches.
    pauseMs: [20_000, 30_000],
    remoteSearch: false,
    terms:
      "Unofficial crawler. LinkedIn's User Agreement prohibits scraping. Logged-out public search only (your account is never used), low volume, personal use only. Links open on linkedin.com.",
  },
  {
    key: 'naukri',
    name: 'Naukri.com',
    label: 'Naukri',
    website: 'https://www.naukri.com',
    reads: 'naukri.com/jobapi/v3/search (the API behind its own search page)',
    terms:
      "Unofficial crawler. Naukri's terms prohibit automated access. Logged-out search only, low volume, personal use only. Links open on naukri.com.",
  },
  {
    key: 'indeed',
    name: 'Indeed India',
    label: 'Indeed',
    website: 'https://in.indeed.com',
    reads: 'Indeed job search (India), as used by its mobile app',
    terms:
      "Unofficial crawler. Indeed's terms prohibit scraping. Logged-out search only, low volume, personal use only. Links open on in.indeed.com.",
  },
  {
    key: 'glassdoor',
    name: 'Glassdoor India',
    label: 'Glassdoor',
    website: 'https://www.glassdoor.co.in/Job',
    reads: 'glassdoor.co.in job search',
    terms:
      "Unofficial crawler. Glassdoor's terms prohibit scraping. Logged-out search only, low volume, personal use only. Links open on glassdoor.co.in.",
  },
];

const ROTATION_MS = 12 * 3_600_000;

/** Picks `n` keywords, moving along the list every 12 h so every keyword gets searched over time. */
export function rotate(list, n, now = Date.now()) {
  if (list.length <= n) return list;
  const start = (Math.floor(now / ROTATION_MS) * n) % list.length;
  return Array.from({ length: n }, (_, i) => list[(start + i) % list.length]);
}

/** "React" → "React developer"; "Python developer" stays as it is. */
export const asSearchTerm = (kw) => (/(developer|engineer|programmer|sde|architect)/i.test(kw) ? kw : `${kw} developer`);

function explain(err, url) {
  if (err instanceof HttpError) {
    try {
      const { detail } = JSON.parse(err.body);
      if (typeof detail === 'string') return { message: detail, paused: err.status === 429 };
    } catch {
      /* not JSON */
    }
    return { message: err.message, paused: err.status === 429 };
  }
  if (/fetch failed|ECONNREFUSED/i.test(err.message)) {
    return {
      message: `The scraper service isn't running at ${url}. Start it with scraper-service/start.cmd (see scraper-service/README.md).`,
      down: true,
    };
  }
  return { message: err.message };
}

function crawler(site) {
  return {
    key: site.key,
    name: `${site.name} (crawler)`,
    website: site.website,
    endpoint: `${config.scraper.url || '<SCRAPER_SERVICE_URL>'}/jobs?site=${site.key}\n${site.reads}`,
    docs: 'https://github.com/speedyapply/JobSpy',
    type: 'Crawler (unofficial)',
    markets: ['india_office', 'remote_india'],
    minIntervalMinutes: config.scraper.intervalMinutes,
    usesKeywords: true,
    requiresKey: true,
    envKeys: ['ENABLE_SCRAPERS', 'SCRAPER_SERVICE_URL'],
    unofficial: true,
    setupHint: 'Start scraper-service (scraper-service/start.cmd), then set ENABLE_SCRAPERS=true and SCRAPER_SERVICE_URL=http://127.0.0.1:5100 in j-hunter-be/.env and restart the backend.',
    terms: site.terms,
    isEnabled: () => config.scraper.enabled && Boolean(config.scraper.url) && config.scraper.sites.includes(site.key),
    disabledReason: () =>
      config.scraper.enabled && config.scraper.url
        ? `Not in SCRAPER_SITES (${config.scraper.sites.join(', ')})`
        : 'Set ENABLE_SCRAPERS=true and SCRAPER_SERVICE_URL in j-hunter-be/.env',

    async fetch({ keywords }) {
      const { url, maxQueries, resultsPerQuery, hoursOld } = config.scraper;
      const searches = [
        ...rotate(keywords, maxQueries).map((kw) => ({ q: asSearchTerm(kw), remote: false })),
        ...(site.remoteSearch === false ? [] : [{ q: asSearchTerm(keywords[0] || 'Full Stack'), remote: true }]),
      ];

      const jobs = [];
      const warnings = [];
      let lastError = null;
      for (const [i, { q, remote }] of searches.entries()) {
        if (i > 0) {
          const [min, max] = site.pauseMs || [5_000, 10_000];
          await sleep(min + Math.random() * (max - min));
        }
        const qs = new URLSearchParams({
          site: site.key,
          q,
          location: 'India',
          remote: String(remote),
          hours_old: String(hoursOld),
          limit: String(resultsPerQuery),
        });
        const label = `"${q}"${remote ? ' (remote)' : ''}`;
        try {
          // No retries: a failed search waits for the next scheduled run.
          const data = await getJson(`${url}/jobs?${qs}`, { timeout: 300_000, retries: 0 });
          for (const job of data.jobs || []) jobs.push({ ...job, via: site.label });
          for (const w of data.warnings || []) warnings.push(`${label}: ${w}`);
        } catch (err) {
          const why = explain(err, url);
          if (why.down) throw new Error(why.message);
          lastError = why.message;
          warnings.push(`${label}: ${why.message}`);
          if (why.paused) break; // the site blocked us: stop for this run
        }
      }

      if (!jobs.length && lastError) throw new Error(lastError);
      jobs.warnings = warnings;
      return jobs;
    },
  };
}

export const [linkedin, naukri, indeed, glassdoor] = SITES.map(crawler);

/**
 * The scraper service's status for the Sources page: { enabled: false } when the crawlers are switched
 * off, otherwise { enabled, url, running, paused: { site: isoTime }, labels, error? }.
 */
export async function scraperStatus() {
  const { enabled, url } = config.scraper;
  if (!enabled || !url) return { enabled: false };
  const labels = Object.fromEntries(SITES.map((s) => [s.key, s.label]));
  try {
    const health = await getJson(`${url}/health`, { timeout: 2_000, retries: 0 });
    return { enabled: true, url, running: true, jobspy: health.jobspy, paused: health.paused || {}, labels };
  } catch (err) {
    return { enabled: true, url, running: false, paused: {}, labels, error: explain(err, url).message };
  }
}

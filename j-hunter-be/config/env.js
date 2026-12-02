import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
// Always load j-hunter-be/.env, no matter which folder the process was started from.
dotenv.config({ path: path.resolve(here, '../.env'), quiet: true });

const env = process.env;
const int = (v, d) => (v === undefined || v === '' ? d : Number.parseInt(v, 10));
const bool = (v, d) =>
  v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());

/**
 * Networks that inspect HTTPS (common on work laptops) re-sign every site with a company certificate
 * that Windows / macOS trust but Node.js does not, so every fetch fails with "fetch failed"
 * (SELF_SIGNED_CERT_IN_CHAIN). Trust the operating system's certificates as well as Node's own.
 * Certificates are still checked. Needs Node 22.19+ or 24.5+; on older Node, set NODE_EXTRA_CA_CERTS.
 */
function trustSystemCertificates() {
  if (!bool(env.USE_SYSTEM_CA, true)) return 'off';
  if (typeof tls.getCACertificates !== 'function' || typeof tls.setDefaultCACertificates !== 'function') {
    return 'unsupported';
  }
  try {
    const certs = new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')]);
    tls.setDefaultCACertificates([...certs]);
    return 'on';
  } catch (err) {
    return `failed: ${err.message}`;
  }
}
const systemCa = trustSystemCertificates();

// Approximate exchange rates to INR, used to convert listed salaries to INR lakhs per year (LPA) for
// the salary filter. Override any of them with SALARY_FX_INR, e.g. "USD=88,EUR=100".
const DEFAULT_FX_INR = { USD: 88, EUR: 100, GBP: 117, CAD: 63, AUD: 57, SGD: 68, AED: 24, CHF: 110, PLN: 24 };
function parseFx(text = '') {
  const fx = { ...DEFAULT_FX_INR };
  for (const pair of text.split(',')) {
    const [cur, rate] = pair.split('=').map((s) => s.trim());
    if (/^[A-Za-z]{3}$/.test(cur || '') && Number(rate) > 0) fx[cur.toUpperCase()] = Number(rate);
  }
  return fx;
}

export const config = {
  env: env.NODE_ENV || 'development',
  port: int(env.PORT, 5000),
  corsOrigin: env.CORS_ORIGIN || 'http://localhost:5173',

  db: {
    url: env.DATABASE_URL || '',
    host: env.DB_HOST || 'localhost',
    port: int(env.DB_PORT, 5432),
    name: env.DB_NAME || 'jhunter',
    user: env.DB_USER || 'postgres',
    password: env.DB_PASSWORD || '',
    ssl: bool(env.DB_SSL, false),
    logging: bool(env.DB_LOGGING, false),
    // Creates the database on first run if it does not exist (needs CREATEDB rights).
    autoCreate: bool(env.DB_AUTO_CREATE, true),
  },

  refresh: {
    // Every 6 hours by default. Remotive asks for max ~4 fetches/day.
    cron: env.REFRESH_CRON || '0 */6 * * *',
    onStart: bool(env.REFRESH_ON_START, true),
    timezone: env.TIMEZONE || 'Asia/Kolkata',
    concurrency: int(env.REFRESH_CONCURRENCY, 4),
  },

  jobs: {
    // Aggregator-board jobs older than this are ignored (company ATS boards only list open jobs).
    maxAgeDays: int(env.JOB_MAX_AGE_DAYS, 45),
    // Jobs not seen again for this many days (from a source that ran OK) are removed.
    staleDays: int(env.JOB_STALE_DAYS, 10),
  },

  keys: {
    adzunaAppId: env.ADZUNA_APP_ID || '',
    adzunaAppKey: env.ADZUNA_APP_KEY || '',
    joobleKey: env.JOOBLE_API_KEY || '',
    rapidApiKey: env.RAPIDAPI_KEY || '',
  },

  reminders: {
    // Tracker: remind you to follow up this many days after applying (and again after each follow-up).
    followUpDays: Math.min(Math.max(int(env.FOLLOW_UP_DAYS, 7), 1), 60),
  },

  salaryFxInr: parseFx(env.SALARY_FX_INR),

  jsearch: {
    // RapidAPI free tier is ~200 requests/month; this source runs once a day.
    maxQueries: int(env.JSEARCH_MAX_QUERIES, 3),
  },

  // LinkedIn / Naukri / Indeed / Glassdoor crawlers, through the local scraper-service (Python + JobSpy).
  scraper: {
    enabled: bool(env.ENABLE_SCRAPERS, false),
    url: (env.SCRAPER_SERVICE_URL || '').replace(/\/+$/, ''),
    sites: (env.SCRAPER_SITES || 'linkedin,naukri,indeed,glassdoor')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    // Searches per site per run (your search keywords, rotating), plus one remote-only search.
    maxQueries: Math.min(Math.max(int(env.SCRAPER_MAX_QUERIES, 3), 1), 6),
    resultsPerQuery: Math.min(Math.max(int(env.SCRAPER_RESULTS_PER_QUERY, 20), 5), 50),
    hoursOld: Math.min(Math.max(int(env.SCRAPER_HOURS_OLD, 72), 24), 720),
    // Never more often than every 6 hours per site.
    intervalMinutes: Math.max(int(env.SCRAPER_INTERVAL_MINUTES, 720), 360),
  },

  // Instahyre, Cutshort and Wellfound: their public job pages, read directly (connectors/indiaBoards.js).
  // Unofficial like the crawlers above, so they are on only with ENABLE_SCRAPERS=true.
  indiaBoards: {
    sites: (env.INDIA_BOARD_SITES || 'instahyre,cutshort,wellfound')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    // Never more often than every 6 hours per site.
    intervalMinutes: Math.max(int(env.INDIA_BOARD_INTERVAL_MINUTES, 720), 360),
  },

  // API rate limits (middleware/rateLimiter.js). TRUST_PROXY: set when a reverse proxy sits in front
  // (e.g. 1 = one proxy hop), so limits count the real client's address instead of the proxy's.
  rateLimit: {
    enabled: bool(env.RATE_LIMIT_ENABLED, true),
    perMinute: Math.max(int(env.RATE_LIMIT_PER_MINUTE, 300), 10),
  },
  trustProxy: /^\d+$/.test(env.TRUST_PROXY || '') ? Number(env.TRUST_PROXY) : env.TRUST_PROXY === 'true' ? 1 : env.TRUST_PROXY || false,

  userAgent: env.HTTP_USER_AGENT || 'J-Hunter/1.0 (personal job-search aggregator)',
  // 'on' | 'off' (USE_SYSTEM_CA=false) | 'unsupported' (Node too old) | 'failed: …'
  systemCa,
};

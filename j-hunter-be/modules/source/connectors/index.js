import { greenhouse, lever, ashby } from './companyBoards.js';
import { smartrecruiters, recruitee, workday } from './moreBoards.js';
import { himalayas, remotive, remoteok, weworkremotely, jobicy, arbeitnow, hackernews } from './remoteBoards.js';
import { adzuna, jooble, jsearch } from './keyedApis.js';
import { linkedin, naukri, indeed, glassdoor } from './scraper.js';

/**
 * Active source connectors. Order = priority when the same job appears on several sources
 * (company careers boards first, because they are the original posting).
 */
export const SOURCES = [
  greenhouse,
  lever,
  ashby,
  smartrecruiters,
  recruitee,
  workday,
  himalayas,
  remotive,
  remoteok,
  weworkremotely,
  jobicy,
  arbeitnow,
  hackernews,
  adzuna,
  jooble,
  jsearch,
  linkedin,
  naukri,
  indeed,
  glassdoor,
].map((s, priority) => ({
  requiresKey: false,
  envKeys: [],
  usesKeywords: false,
  applyMaxAge: true,
  dedupeById: false,
  isEnabled: () => true,
  ...s,
  priority,
}));

export const SOURCE_BY_KEY = Object.fromEntries(SOURCES.map((s) => [s.key, s]));

/** Sites J-Hunter does NOT read yet (LinkedIn, Naukri, Indeed and Glassdoor are read by the crawlers above). */
export const PLANNED_SOURCES = [
  { key: 'foundit', name: 'foundit (Monster India)', website: 'https://www.foundit.in', note: 'No public API. JobSpy has no foundit crawler yet. Add jobs you find there to the Tracker by hand.' },
  { key: 'wellfound', name: 'Wellfound (AngelList Talent)', website: 'https://wellfound.com/jobs', note: 'Startup jobs; no public API. Phase 2 candidate.' },
  { key: 'instahyre', name: 'Instahyre', website: 'https://www.instahyre.com', note: 'India tech hiring platform; no public API. Phase 2 candidate.' },
  { key: 'cutshort', name: 'Cutshort', website: 'https://cutshort.io', note: 'India tech hiring platform; no public API. Phase 2 candidate.' },
  { key: 'hirist', name: 'Hirist.tech', website: 'https://www.hirist.tech', note: 'India tech job board; no public API. Phase 2 candidate.' },
];

/** Connectors that read a list of companies' careers boards (the `companies` table), by key. */
export const COMPANY_ATS = SOURCES.filter((s) => s.usesCompanies);

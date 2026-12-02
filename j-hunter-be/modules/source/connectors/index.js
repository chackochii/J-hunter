import { greenhouse, lever, ashby } from './companyBoards.js';
import { smartrecruiters, recruitee, workday } from './moreBoards.js';
import { himalayas, remotive, remoteok, weworkremotely, jobicy, arbeitnow, hackernews } from './remoteBoards.js';
import { adzuna, jooble, jsearch } from './keyedApis.js';
import { linkedin, naukri, indeed, glassdoor } from './scraper.js';
import { instahyre, cutshort, wellfound } from './indiaBoards.js';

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
  instahyre,
  cutshort,
  wellfound,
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

/**
 * Sites J-Hunter does NOT read, and why. Jobs from them can still be saved with the browser extension
 * (extension/), one at a time while you browse.
 */
export const PLANNED_SOURCES = [
  {
    key: 'foundit',
    name: 'foundit (Monster India)',
    website: 'https://www.foundit.in',
    note: "Its servers refuse every automated request (HTTP 403 from bot protection, even for robots.txt), and J-Hunter doesn't disguise itself to get past that. Save jobs from foundit with the browser extension.",
  },
  {
    key: 'hirist',
    name: 'Hirist.tech',
    website: 'https://www.hirist.tech',
    note: "Its public pages carry no jobs: the lists load in the browser from a private API, which J-Hunter doesn't call. Save jobs from Hirist with the browser extension.",
  },
];

/** Connectors that read a list of companies' careers boards (the `companies` table), by key. */
export const COMPANY_ATS = SOURCES.filter((s) => s.usesCompanies);

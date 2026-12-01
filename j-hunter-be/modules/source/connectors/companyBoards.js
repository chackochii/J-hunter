/**
 * Company careers boards hosted on Greenhouse, Lever and Ashby. These ATS vendors publish
 * official, unauthenticated JSON APIs for each company's job board — that is how companies
 * embed their own careers pages. We read the companies in the `companies` table (seeded from
 * config/companies.js, managed on the Sources page) and keep only roles located in India or remote
 * roles open to India.
 *
 * Each connector has `fetchCompany(company)` → that company's relevant jobs, with `.total` set to the
 * number of open postings on its board. `fetch()` runs it for every enabled company; adding a company
 * runs it once to check the board exists.
 */
import { COMPANY_BOARDS } from '../../../config/companies.js';
import { getJson } from '../../../utils/http.js';
import { settleLimit } from '../../../utils/async.js';
import { isIndiaText, indiaEligibility } from '../../job/service/classify.js';

/** Keep India-located roles, and remote roles unless they are clearly restricted elsewhere. */
export function relevant(locationText, isRemote) {
  if (isIndiaText(locationText)) return true;
  return Boolean(isRemote) && indiaEligibility(locationText) !== false;
}

/** Marks a company's job list with how many postings its board has in total (before the India filter). */
export function withTotal(jobs, total, companyName) {
  jobs.total = total;
  if (companyName) jobs.companyName = companyName;
  return jobs;
}

/** `fetch()` shared by every company-board connector: the refresh passes the enabled companies. */
export function fetchAllCompanies(ctx = {}) {
  return eachCompany(ctx.companies ?? this.companies, (c) => this.fetchCompany(c, ctx), this.companyConcurrency || 4);
}

async function eachCompany(list, fn, limit = 4) {
  const results = await settleLimit(list, limit, fn);
  const failed = results.filter((r) => !r.ok);
  const jobs = results.filter((r) => r.ok).flatMap((r) => r.value);
  // Surface partial failures without throwing away the companies that worked.
  if (failed.length === results.length && failed.length) throw failed[0].error;
  jobs.warnings = failed.map((r) => `${r.item.slug}: ${r.error.message}`);
  return jobs;
}

// ---------------------------------------------------------------------------------------------
export const greenhouse = {
  key: 'greenhouse',
  name: 'Greenhouse company boards',
  website: 'https://www.greenhouse.com',
  endpoint: 'https://boards-api.greenhouse.io/v1/boards/<company>/jobs?content=true',
  docs: 'https://developers.greenhouse.io/job-board.html',
  type: 'Official ATS job-board API',
  markets: ['india_office', 'remote_india', 'remote_global'],
  minIntervalMinutes: 360,
  applyMaxAge: false, // boards only list open roles
  dedupeById: true,
  companies: COMPANY_BOARDS.greenhouse,
  terms: 'Public Job Board API published by Greenhouse for each company. Links go to the company careers page.',
  usesCompanies: true,
  boardUrl: 'boards.greenhouse.io/<slug>',
  fetch: fetchAllCompanies,
  async fetchCompany(c) {
    const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(c.slug)}/jobs?content=true`, { timeout: 60_000 });
    const all = data.jobs || [];
    const jobs = all
      .map((j) => {
        const offices = (j.offices || []).map((o) => o.location || o.name).filter(Boolean);
        const location = [j.location?.name, ...offices].filter(Boolean).join(' / ');
        const isRemote = /(?<![a-z])remote(?![a-z])/i.test(location);
        return { j, location, isRemote };
      })
      .filter(({ location, isRemote }) => relevant(location, isRemote))
      .map(({ j, location, isRemote }) => ({
        sourceJobId: `${c.slug}:${j.id}`,
        title: j.title,
        company: j.company_name || c.name,
        location: j.location?.name || location,
        eligibilityText: location,
        remote: isRemote ? true : null,
        tags: (j.departments || []).map((d) => d.name),
        descriptionHtml: j.content,
        url: j.absolute_url,
        postedAt: j.first_published || j.updated_at,
        via: `${c.name} careers (Greenhouse)`,
      }));
    return withTotal(jobs, all.length, all[0]?.company_name);
  },
};

// ---------------------------------------------------------------------------------------------
const LEVER_MODE = { onsite: 'onsite', remote: 'remote', hybrid: 'hybrid' };

export const lever = {
  key: 'lever',
  name: 'Lever company boards',
  website: 'https://www.lever.co',
  endpoint: 'https://api.lever.co/v0/postings/<company>?mode=json',
  docs: 'https://github.com/lever/postings-api',
  type: 'Official ATS job-board API',
  markets: ['india_office', 'remote_india', 'remote_global'],
  minIntervalMinutes: 360,
  applyMaxAge: false,
  dedupeById: true,
  companies: COMPANY_BOARDS.lever,
  terms: 'Public Postings API published by Lever for each company. Links go to the company careers page.',
  usesCompanies: true,
  boardUrl: 'jobs.lever.co/<slug>',
  fetch: fetchAllCompanies,
  async fetchCompany(c) {
    const data = await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(c.slug)}?mode=json`, { timeout: 60_000 });
    const all = Array.isArray(data) ? data : [];
    const jobs = all
      .map((j) => {
        const cat = j.categories || {};
        const location = (cat.allLocations?.length ? cat.allLocations : [cat.location]).filter(Boolean).join(' / ');
        const country = j.country === 'IN' ? 'India' : j.country || '';
        const workMode = LEVER_MODE[j.workplaceType] || null;
        return { j, cat, location, country, workMode };
      })
      .filter(({ location, country, workMode }) =>
        relevant(`${location} ${country}`, workMode === 'remote' || /remote/i.test(location)),
      )
      .map(({ j, cat, location, country, workMode }) => ({
        sourceJobId: `${c.slug}:${j.id}`,
        title: j.text,
        company: c.name,
        location,
        eligibilityText: location,
        country,
        workMode,
        employmentType: cat.commitment,
        tags: [cat.team, cat.department].filter(Boolean),
        descriptionHtml: [
          j.description || j.descriptionBody,
          ...(j.lists || []).map((l) => `<h4>${l.text}</h4><ul>${l.content}</ul>`),
          j.additional,
        ]
          .filter(Boolean)
          .join('\n'),
        url: j.hostedUrl,
        postedAt: j.createdAt,
        via: `${c.name} careers (Lever)`,
      }));
    return withTotal(jobs, all.length);
  },
};

// ---------------------------------------------------------------------------------------------
const ASHBY_MODE = { OnSite: 'onsite', Remote: 'remote', Hybrid: 'hybrid' };

export const ashby = {
  key: 'ashby',
  name: 'Ashby company boards',
  website: 'https://www.ashbyhq.com',
  endpoint: 'https://api.ashbyhq.com/posting-api/job-board/<company>',
  docs: 'https://developers.ashbyhq.com/docs/public-job-posting-api',
  type: 'Official ATS job-board API',
  markets: ['india_office', 'remote_india', 'remote_global'],
  minIntervalMinutes: 360,
  applyMaxAge: false,
  dedupeById: true,
  companies: COMPANY_BOARDS.ashby,
  terms: 'Public Job Posting API published by Ashby for each company. Links go to the company careers page.',
  usesCompanies: true,
  boardUrl: 'jobs.ashbyhq.com/<slug>',
  fetch: fetchAllCompanies,
  async fetchCompany(c) {
    const data = await getJson(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(c.slug)}?includeCompensation=true`,
      { timeout: 60_000 },
    );
    const all = (data.jobs || []).filter((j) => j.isListed !== false);
    const jobs = all
      .map((j) => {
        const secondary = (j.secondaryLocations || []).map((l) => l.location).filter(Boolean);
        const countries = [
          j.address?.postalAddress?.addressCountry,
          ...(j.secondaryLocations || []).map((l) => l.address?.postalAddress?.addressCountry || l.address?.addressCountry),
        ]
          .filter(Boolean)
          .join(', ');
        const location = [j.location, ...secondary].filter(Boolean).join(' / ');
        const workMode = ASHBY_MODE[j.workplaceType] || (j.isRemote ? 'remote' : null);
        return { j, location, countries, workMode };
      })
      .filter(({ location, countries, workMode }) => relevant(`${location} ${countries}`, workMode === 'remote'))
      .map(({ j, location, countries, workMode }) => ({
        sourceJobId: `${c.slug}:${j.id}`,
        title: j.title,
        company: c.name,
        location,
        eligibilityText: `${location} ${countries}`.trim(),
        country: /india/i.test(countries) ? 'India' : '',
        workMode,
        employmentType: j.employmentType?.replace(/([a-z])([A-Z])/g, '$1 $2'),
        salaryText: j.compensation?.compensationTierSummary || null,
        tags: [j.department, j.team].filter(Boolean),
        descriptionHtml: j.descriptionHtml,
        url: j.jobUrl,
        postedAt: j.publishedAt,
        via: `${c.name} careers (Ashby)`,
      }));
    return withTotal(jobs, all.length);
  },
};

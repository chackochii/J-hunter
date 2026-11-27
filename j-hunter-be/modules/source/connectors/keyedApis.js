/**
 * Optional sources that need a free API key. They switch on automatically when the key is
 * present in j-hunter-be/.env. These are the legitimate way to get India listings that originally
 * appear on Naukri, LinkedIn, Indeed, Glassdoor, foundit, etc.
 *
 * NOTE: these three connectors are written against the providers' public documentation but
 * could not be exercised end-to-end without keys. The Sources page shows their live status
 * after your first refresh.
 */
import { config } from '../../../config/env.js';
import { getJson, postJson, sleep } from '../../../utils/http.js';
import { cleanLine, num } from '../../../utils/text.js';

const REMOTE_TEXT = /(?<![a-z])(remote|work from home|work-from-home|wfh)(?![a-z])/i;

// ---------------------------------------------------------------------------------------------
export const adzuna = {
  key: 'adzuna',
  name: 'Adzuna (India)',
  website: 'https://www.adzuna.in',
  endpoint: 'https://api.adzuna.com/v1/api/jobs/in/search/1',
  docs: 'https://developer.adzuna.com/docs/search',
  type: 'Partner API (free key)',
  markets: ['india_office', 'remote_india'],
  minIntervalMinutes: 360,
  usesKeywords: true,
  requiresKey: true,
  envKeys: ['ADZUNA_APP_ID', 'ADZUNA_APP_KEY'],
  signup: 'https://developer.adzuna.com/signup',
  terms: 'Free developer key. Link to the Adzuna redirect URL and credit Adzuna. Aggregates many Indian job sites.',
  isEnabled: () => Boolean(config.keys.adzunaAppId && config.keys.adzunaAppKey),
  async fetch({ keywords }) {
    const out = [];
    for (const what of keywords.slice(0, 4)) {
      const qs = new URLSearchParams({
        app_id: config.keys.adzunaAppId,
        app_key: config.keys.adzunaAppKey,
        results_per_page: '50',
        what,
        max_days_old: '30',
        sort_by: 'date',
        'content-type': 'application/json',
      });
      const data = await getJson(`${this.endpoint}?${qs}`);
      for (const j of data.results || []) {
        const title = cleanLine(j.title);
        const desc = j.description || '';
        out.push({
          sourceJobId: j.id,
          title,
          company: j.company?.display_name,
          location: j.location?.display_name,
          country: 'India',
          remote: REMOTE_TEXT.test(`${title} ${desc}`) ? true : null,
          employmentType: [j.contract_time, j.contract_type].filter(Boolean).join(', ').replace(/_/g, ' '),
          salaryMin: num(j.salary_min),
          salaryMax: num(j.salary_max),
          salaryCurrency: num(j.salary_max) ? 'INR' : null,
          salaryPeriod: num(j.salary_max) ? 'year' : null,
          salaryText: j.salary_is_predicted === '1' ? 'Estimated by Adzuna' : null,
          tags: [j.category?.label].filter(Boolean),
          descriptionText: cleanLine(desc, 5000),
          url: j.redirect_url,
          postedAt: j.created,
          via: 'Adzuna',
        });
      }
      await sleep(400);
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
export const jooble = {
  key: 'jooble',
  name: 'Jooble (India)',
  website: 'https://in.jooble.org',
  endpoint: 'https://jooble.org/api/<key>',
  docs: 'https://jooble.org/api/about',
  type: 'Partner API (free key)',
  markets: ['india_office', 'remote_india'],
  minIntervalMinutes: 360,
  usesKeywords: true,
  requiresKey: true,
  envKeys: ['JOOBLE_API_KEY'],
  signup: 'https://jooble.org/api/about',
  terms: 'Free key on request. Link to the Jooble URL. Aggregates Naukri, Indeed, Shine, TimesJobs and company sites.',
  isEnabled: () => Boolean(config.keys.joobleKey),
  async fetch({ keywords }) {
    const out = [];
    for (const kw of keywords.slice(0, 4)) {
      const data = await postJson(`https://jooble.org/api/${config.keys.joobleKey}`, {
        keywords: kw,
        location: 'India',
        page: '1',
      });
      for (const j of data.jobs || []) {
        const title = cleanLine(j.title);
        const snippet = j.snippet || '';
        out.push({
          sourceJobId: j.id,
          title,
          company: j.company,
          location: j.location || 'India',
          country: 'India',
          remote: REMOTE_TEXT.test(`${title} ${snippet} ${j.location} ${j.type}`) ? true : null,
          employmentType: j.type,
          salaryText: j.salary || null,
          descriptionHtml: snippet,
          url: j.link,
          postedAt: j.updated,
          via: j.source ? `Jooble · ${j.source}` : 'Jooble',
        });
      }
      await sleep(400);
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
export const jsearch = {
  key: 'jsearch',
  name: 'JSearch — Google for Jobs (LinkedIn, Indeed, Naukri, Glassdoor…)',
  website: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch',
  endpoint: 'https://jsearch.p.rapidapi.com/search',
  docs: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch',
  type: 'Commercial API via RapidAPI (free tier)',
  markets: ['india_office', 'remote_india', 'remote_global'],
  minIntervalMinutes: 1440, // free tier ≈ 200 requests / month
  usesKeywords: true,
  requiresKey: true,
  envKeys: ['RAPIDAPI_KEY'],
  signup: 'https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch/pricing',
  terms:
    'Returns Google-for-Jobs results, each tagged with its publisher (LinkedIn, Indeed, Naukri.com, Glassdoor…). Links open on the publisher site. Free tier ~200 requests/month.',
  isEnabled: () => Boolean(config.keys.rapidApiKey),
  async fetch({ keywords }) {
    const headers = { 'X-RapidAPI-Key': config.keys.rapidApiKey, 'X-RapidAPI-Host': 'jsearch.p.rapidapi.com' };
    const max = Math.max(1, config.jsearch.maxQueries);
    const queries = [
      ...keywords.slice(0, max).map((k) => ({ query: `${k} developer jobs in India`, country: 'in' })),
      { query: `remote ${keywords[0] || 'full stack'} developer`, country: 'in', work_from_home: 'true' },
    ];
    const out = [];
    for (const q of queries) {
      const qs = new URLSearchParams({ page: '1', num_pages: '1', date_posted: 'week', ...q });
      const data = await getJson(`${this.endpoint}?${qs}`, { headers });
      for (const j of data.data || []) {
        const country = j.job_country === 'IN' ? 'India' : j.job_country || '';
        const location = j.job_location || [j.job_city, j.job_state, country].filter(Boolean).join(', ');
        out.push({
          sourceJobId: j.job_id,
          title: j.job_title,
          company: j.employer_name,
          companyLogo: j.employer_logo,
          location: j.job_is_remote ? `Remote${location ? ` · ${location}` : ''}` : location,
          eligibilityText: location,
          country,
          remote: Boolean(j.job_is_remote),
          employmentType: j.job_employment_type,
          salaryMin: num(j.job_min_salary),
          salaryMax: num(j.job_max_salary),
          salaryCurrency: j.job_salary_currency || null,
          salaryPeriod: j.job_salary_period?.toLowerCase() || null,
          tags: j.job_required_skills || [],
          descriptionText: j.job_description,
          url: j.job_apply_link || j.job_google_link,
          postedAt: j.job_posted_at_datetime_utc || j.job_posted_at_timestamp,
          via: j.job_publisher ? `${j.job_publisher} (via JSearch)` : 'JSearch',
        });
      }
      await sleep(600);
    }
    return out;
  },
};

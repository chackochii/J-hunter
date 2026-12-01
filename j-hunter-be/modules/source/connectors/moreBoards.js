/**
 * More company careers boards: SmartRecruiters, Recruitee and Workday. Like Greenhouse, Lever and
 * Ashby (companyBoards.js), these are the JSON endpoints each vendor serves for a company's own public
 * careers page. No key, no login. Companies come from the `companies` table (Sources page).
 *
 * SmartRecruiters and Workday list postings without their descriptions, so each relevant posting
 * needs one more request. Those are kept small on purpose: developer roles in India only, a cap per
 * company, and a cache so a posting's description is fetched once while the server is running.
 */
import { COMPANY_BOARDS } from '../../../config/companies.js';
import { getJson, postJson } from '../../../utils/http.js';
import { settleLimit } from '../../../utils/async.js';
import { isTechRole, isIndiaText } from '../../job/service/classify.js';
import { fetchAllCompanies, relevant, withTotal } from './companyBoards.js';

const MARKETS = ['india_office', 'remote_india', 'remote_global'];

/** Remembers up to `max` values by key (posting descriptions), oldest dropped first. */
function memo(max = 3000) {
  const map = new Map();
  return async (key, load) => {
    if (map.has(key)) return map.get(key);
    const value = await load();
    map.set(key, value);
    if (map.size > max) map.delete(map.keys().next().value);
    return value;
  };
}

// ---------------------------------------------------------------------------------------------
// SmartRecruiters: https://developers.smartrecruiters.com/docs/posting-api
// ---------------------------------------------------------------------------------------------
const SR_API = 'https://api.smartrecruiters.com/v1/companies';
const SR_PAGE = 100;
const SR_MAX_PAGES = 3;
const SR_MAX_DETAILS = 40;
const srDetail = memo();

const srSection = (s) => (s?.text ? `<h4>${s.title || ''}</h4>${s.text}` : '');

export const smartrecruiters = {
  key: 'smartrecruiters',
  name: 'SmartRecruiters company boards',
  website: 'https://www.smartrecruiters.com',
  endpoint: 'https://api.smartrecruiters.com/v1/companies/<company>/postings?country=in',
  docs: 'https://developers.smartrecruiters.com/docs/posting-api',
  type: 'Official ATS job-board API',
  markets: MARKETS,
  minIntervalMinutes: 720,
  applyMaxAge: false,
  dedupeById: true,
  usesCompanies: true,
  boardUrl: 'jobs.smartrecruiters.com/<slug>',
  companies: COMPANY_BOARDS.smartrecruiters,
  terms:
    'Public Posting API published by SmartRecruiters for each company. Reads postings in India, then the description of up to 40 developer roles per company. Links go to the company careers page.',
  fetch: fetchAllCompanies,
  /** `opts.check` (adding a company): also tell an unknown id apart from a company with no roles in India. */
  async fetchCompany(c, opts = {}) {
    const id = encodeURIComponent(c.slug);
    const postings = [];
    let total = 0;
    for (let page = 0; page < SR_MAX_PAGES; page += 1) {
      const data = await getJson(`${SR_API}/${id}/postings?country=in&limit=${SR_PAGE}&offset=${page * SR_PAGE}`, { timeout: 45_000 });
      total = data.totalFound ?? total;
      postings.push(...(data.content || []));
      if (postings.length >= total || !(data.content || []).length) break;
    }
    if (!postings.length && opts.check) {
      // The API answers 200 with nothing for an id that doesn't exist, so look without the country filter.
      const any = await getJson(`${SR_API}/${id}/postings?limit=1`, { timeout: 45_000 });
      if (!any.totalFound) throw Object.assign(new Error(`No postings found for "${c.slug}"`), { status: 404 });
      return withTotal([], any.totalFound, any.content?.[0]?.company?.name);
    }

    const wanted = postings
      .filter((p) => isTechRole(p.name || ''))
      .sort((a, b) => String(b.releasedDate).localeCompare(String(a.releasedDate)))
      .slice(0, SR_MAX_DETAILS);
    const details = await settleLimit(wanted, 3, (p) =>
      srDetail(`${c.slug}:${p.id}`, () => getJson(`${SR_API}/${id}/postings/${encodeURIComponent(p.id)}`, { timeout: 45_000 })),
    );

    const jobs = wanted.map((p, i) => {
      const d = details[i].ok ? details[i].value : null;
      const loc = p.location || {};
      const location = [loc.city, loc.region, 'India'].filter(Boolean).join(', ');
      const sections = d?.jobAd?.sections || {};
      return {
        sourceJobId: `${c.slug}:${p.id}`,
        title: p.name,
        company: c.name || p.company?.name,
        location,
        eligibilityText: location,
        country: 'India',
        workMode: loc.remote ? 'remote' : loc.hybrid ? 'hybrid' : null,
        employmentType: p.typeOfEmployment?.label,
        seniority: /not applicable/i.test(p.experienceLevel?.label || '') ? null : p.experienceLevel?.label,
        tags: [p.department?.label, p.function?.label].filter(Boolean),
        descriptionHtml: [sections.jobDescription, sections.qualifications, sections.additionalInformation].map(srSection).join('\n'),
        url: d?.postingUrl || `https://jobs.smartrecruiters.com/${id}/${p.id}`,
        postedAt: p.releasedDate,
        via: `${c.name} careers (SmartRecruiters)`,
      };
    });
    return withTotal(jobs, total, postings[0]?.company?.name);
  },
};

// ---------------------------------------------------------------------------------------------
// Recruitee: https://docs.recruitee.com/reference/offers  (the careers-site API)
// ---------------------------------------------------------------------------------------------
const RECRUITEE_PERIOD = { hour: 'hour', day: 'day', week: 'week', month: 'month', year: 'year' };

export const recruitee = {
  key: 'recruitee',
  name: 'Recruitee company boards',
  website: 'https://recruitee.com',
  endpoint: 'https://<company>.recruitee.com/api/offers/',
  docs: 'https://docs.recruitee.com/reference/offers',
  type: 'Official ATS job-board API',
  markets: MARKETS,
  minIntervalMinutes: 360,
  applyMaxAge: false,
  dedupeById: true,
  usesCompanies: true,
  boardUrl: '<slug>.recruitee.com',
  companies: COMPANY_BOARDS.recruitee,
  terms: 'Public careers-site API published by Recruitee for each company. Links go to the company careers page.',
  fetch: fetchAllCompanies,
  async fetchCompany(c) {
    const data = await getJson(`https://${c.slug}.recruitee.com/api/offers/`, { timeout: 60_000 });
    const all = (data.offers || []).filter((o) => !o.status || o.status === 'published');
    const jobs = all
      .map((o) => {
        const places = (o.locations || []).map((l) => [l.city, l.state, l.country].filter(Boolean).join(', '));
        const location = o.location || places[0] || [o.city, o.country].filter(Boolean).join(', ');
        const everywhere = [location, ...places, o.country].filter(Boolean).join(' / ');
        const inIndia = o.country_code === 'IN' || (o.locations || []).some((l) => l.country_code === 'IN');
        return { o, location, everywhere, inIndia };
      })
      .filter(({ o, everywhere, inIndia }) => inIndia || relevant(everywhere, o.remote))
      .map(({ o, location, everywhere, inIndia }) => ({
        sourceJobId: `${c.slug}:${o.id}`,
        title: o.title,
        company: c.name || o.company_name,
        location,
        eligibilityText: everywhere,
        country: inIndia ? 'India' : '',
        workMode: o.remote ? 'remote' : o.hybrid ? 'hybrid' : o.on_site ? 'onsite' : null,
        employmentType: String(o.employment_type_code || '').replace(/_/g, ' ') || null,
        salaryMin: o.salary?.min,
        salaryMax: o.salary?.max,
        salaryCurrency: o.salary?.currency,
        salaryPeriod: RECRUITEE_PERIOD[o.salary?.period] || o.salary?.period,
        tags: [o.department, ...(o.tags || [])].filter(Boolean),
        descriptionHtml: [o.description, o.requirements && `<h4>Requirements</h4>${o.requirements}`].filter(Boolean).join('\n'),
        url: o.careers_url,
        postedAt: o.published_at || o.created_at,
        via: `${c.name} careers (Recruitee)`,
      }));
    return withTotal(jobs, all.length, all[0]?.company_name);
  },
};

// ---------------------------------------------------------------------------------------------
// Workday: the JSON its own career sites load (<tenant>.wdN.myworkdayjobs.com/wday/cxs/…).
// A company is "<tenant>.<wdN>/<site>", e.g. "nvidia.wd5/NVIDIAExternalCareerSite".
// ---------------------------------------------------------------------------------------------
const WD_SLUG_RX = /^([a-z0-9_-]+)\.(wd\d{1,3})\/([A-Za-z0-9_-]+)$/;
const WD_MAX_SEARCHES = 4;
const WD_MAX_DETAILS = 15;
const wdDetail = memo();

/** "nvidia.wd5/NVIDIAExternalCareerSite" → API base and public site URLs (null when malformed). */
export function workdayUrls(slug) {
  const m = WD_SLUG_RX.exec(String(slug || ''));
  if (!m) return null;
  const [, tenant, wd, site] = m;
  const host = `https://${tenant}.${wd}.myworkdayjobs.com`;
  return { api: `${host}/wday/cxs/${tenant}/${site}`, site: `${host}/${site}` };
}

/** Workday only says "Posted 12 Days Ago"; the posting's page has the real date. This is the fallback. */
export function workdayPostedOn(text, now = Date.now()) {
  const t = String(text || '').toLowerCase();
  if (t.includes('today')) return new Date(now);
  if (t.includes('yesterday')) return new Date(now - 86_400_000);
  const m = /(\d+)\+?\s*days?/.exec(t);
  return m ? new Date(now - Number(m[1]) * 86_400_000) : null;
}

export const workday = {
  key: 'workday',
  name: 'Workday company boards',
  website: 'https://www.workday.com',
  endpoint: 'https://<tenant>.wdN.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs',
  type: 'Careers-site JSON (not a documented API)',
  markets: MARKETS,
  minIntervalMinutes: 720,
  applyMaxAge: false,
  dedupeById: true,
  usesCompanies: true,
  usesKeywords: true,
  boardUrl: '<tenant>.wdN.myworkdayjobs.com/<site>',
  companyConcurrency: 2,
  companies: COMPANY_BOARDS.workday,
  terms:
    "The JSON that each company's Workday careers site loads in the browser. Workday doesn't document it, so it may change. Low volume: up to 4 searches (your search keywords + India) and 15 job pages per company, twice a day. Links go to the company careers page.",
  fetch: fetchAllCompanies,
  async fetchCompany(c, { keywords = [] } = {}) {
    const urls = workdayUrls(c.slug);
    if (!urls) throw new Error(`"${c.slug}" isn't a Workday site (expected tenant.wdN/site)`);
    const terms = [...keywords.slice(0, WD_MAX_SEARCHES - 1).map((k) => `${k} India`), 'Software Engineer India'];

    const found = new Map();
    let total = 0;
    for (const searchText of terms) {
      const data = await postJson(`${urls.api}/jobs`, { appliedFacets: {}, limit: 20, offset: 0, searchText }, { timeout: 45_000 });
      total = Math.max(total, data.total || 0);
      for (const p of data.jobPostings || []) {
        if (p.externalPath && !found.has(p.externalPath)) found.set(p.externalPath, p);
      }
    }

    // "/job/India-Bengaluru/Senior-Engineer_JR123" → the place is in the path even when the text says "3 Locations".
    const place = (p) => `${p.locationsText || ''} ${String(p.externalPath).split('/')[2]?.replace(/-/g, ' ') || ''}`;
    const wanted = [...found.values()].filter((p) => isTechRole(p.title || '') && isIndiaText(place(p))).slice(0, WD_MAX_DETAILS);
    const details = await settleLimit(wanted, 2, (p) =>
      wdDetail(`${c.slug}:${p.externalPath}`, () => getJson(`${urls.api}${p.externalPath}`, { timeout: 45_000 })),
    );

    const jobs = wanted.map((p, i) => {
      const info = details[i].ok ? details[i].value?.jobPostingInfo || {} : {};
      const places = [info.location, ...(info.additionalLocations || [])].filter(Boolean);
      const location = places.length ? places.join(' / ') : place(p).trim();
      const remote = /remote/i.test(`${info.remoteType || ''} ${location}`);
      return {
        sourceJobId: `${c.slug}:${info.jobReqId || p.bulletFields?.[0] || p.externalPath}`,
        title: info.title || p.title,
        company: c.name,
        location,
        eligibilityText: location,
        country: 'India',
        remote: remote ? true : null,
        employmentType: info.timeType,
        descriptionHtml: info.jobDescription,
        url: info.externalUrl || `${urls.site}${p.externalPath}`,
        postedAt: info.startDate || workdayPostedOn(p.postedOn),
        via: `${c.name} careers (Workday)`,
      };
    });
    return withTotal(jobs, total);
  },
};

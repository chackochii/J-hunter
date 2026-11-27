/**
 * Remote-first job boards with free public APIs / feeds (no key needed).
 * Each connector returns "raw" jobs in J-Hunter's common shape; the aggregator classifies,
 * filters, de-duplicates and scores them.
 *
 * Raw job shape:
 *   { sourceJobId, title, company, companyLogo, location, eligibilityText, country,
 *     remote, workMode, indiaEligible, employmentType, seniority,
 *     salaryMin, salaryMax, salaryCurrency, salaryPeriod, salaryText,
 *     tags, descriptionHtml, descriptionText, url, postedAt, via }
 */
import { XMLParser } from 'fast-xml-parser';
import { getJson, getText, sleep } from '../../../utils/http.js';
import { cleanLine, num } from '../../../utils/text.js';

// ---------------------------------------------------------------------------------------------
export const remotive = {
  key: 'remotive',
  name: 'Remotive',
  website: 'https://remotive.com',
  endpoint: 'https://remotive.com/api/remote-jobs',
  docs: 'https://remotive.com/api-documentation',
  type: 'Public JSON API',
  markets: ['remote_global', 'remote_india'],
  minIntervalMinutes: 360,
  terms:
    'Free API. Must credit Remotive and link back to the Remotive job URL. Max ~4 fetches per day. Listings are delayed 24h.',
  async fetch() {
    const data = await getJson(this.endpoint);
    return (data.jobs || []).map((j) => ({
      sourceJobId: j.id,
      title: j.title,
      company: j.company_name,
      companyLogo: j.company_logo,
      location: j.candidate_required_location,
      eligibilityText: j.candidate_required_location,
      remote: true,
      employmentType: j.job_type?.replace(/_/g, ' '),
      salaryText: j.salary,
      tags: j.tags,
      descriptionHtml: j.description,
      url: j.url,
      postedAt: j.publication_date,
    }));
  },
};

// ---------------------------------------------------------------------------------------------
export const remoteok = {
  key: 'remoteok',
  name: 'Remote OK',
  website: 'https://remoteok.com',
  endpoint: 'https://remoteok.com/api',
  docs: 'https://remoteok.com/api',
  type: 'Public JSON API',
  markets: ['remote_global', 'remote_india'],
  minIntervalMinutes: 360,
  terms:
    'Free API. Must link back (followed link, no nofollow) to the Remote OK job URL and mention Remote OK as the source. Do not use the Remote OK logo.',
  async fetch() {
    const data = await getJson(this.endpoint);
    return (Array.isArray(data) ? data.slice(1) : [])
      .filter((j) => j && j.id && j.position)
      .map((j) => ({
        sourceJobId: j.id,
        title: j.position,
        company: j.company,
        companyLogo: j.company_logo || j.logo || null,
        location: j.location || 'Worldwide',
        eligibilityText: j.location,
        remote: true,
        salaryMin: num(j.salary_min),
        salaryMax: num(j.salary_max),
        salaryCurrency: num(j.salary_max) ? 'USD' : null,
        salaryPeriod: num(j.salary_max) ? 'year' : null,
        tags: j.tags,
        descriptionHtml: j.description,
        url: j.url, // Remote OK requires linking to its own job page
        postedAt: j.date || j.epoch,
      }));
  },
};

// ---------------------------------------------------------------------------------------------
const WWR_FEEDS = [
  'https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss',
  'https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss',
  'https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss',
];
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: false, trimValues: true });

export const weworkremotely = {
  key: 'weworkremotely',
  name: 'We Work Remotely',
  website: 'https://weworkremotely.com',
  endpoint: WWR_FEEDS.join('\n'),
  docs: 'https://weworkremotely.com/remote-job-rss-feed',
  type: 'RSS feeds',
  markets: ['remote_global', 'remote_india'],
  minIntervalMinutes: 360,
  terms: 'Public RSS feeds. Link back to the original We Work Remotely listing.',
  async fetch() {
    const out = [];
    for (const feed of WWR_FEEDS) {
      const doc = xml.parse(await getText(feed));
      let items = doc?.rss?.channel?.item || [];
      if (!Array.isArray(items)) items = [items];
      for (const it of items) {
        const full = cleanLine(it.title);
        const idx = full.indexOf(': ');
        const company = idx > 0 ? full.slice(0, idx) : '';
        const title = idx > 0 ? full.slice(idx + 2) : full;
        const region = cleanLine(it.region) || cleanLine(it.country);
        out.push({
          sourceJobId: it.guid?.['#text'] || it.guid || it.link,
          title,
          company,
          companyLogo: it['media:content']?.['@_url'] || null,
          location: region || 'Remote',
          eligibilityText: [region, cleanLine(it.country), cleanLine(it.state)].filter(Boolean).join(', '),
          remote: true,
          employmentType: cleanLine(it.type),
          tags: cleanLine(it.skills).split(/,\s*/).filter(Boolean),
          descriptionHtml: it.description,
          url: it.link,
          postedAt: it.pubDate,
        });
      }
      await sleep(300);
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
export const jobicy = {
  key: 'jobicy',
  name: 'Jobicy',
  website: 'https://jobicy.com',
  endpoint: 'https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering&geo=apac|anywhere',
  docs: 'https://jobi.cy/apidocs',
  type: 'Public JSON API',
  markets: ['remote_global', 'remote_india'],
  minIntervalMinutes: 360,
  terms: 'Free API. Credit Jobicy with a direct link; application buttons must go to the original Jobicy job URL.',
  async fetch() {
    const out = [];
    // Jobicy has no India filter — APAC and "Anywhere" are the regions open to India.
    for (const geo of ['apac', 'anywhere']) {
      const data = await getJson(`https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering&geo=${geo}`);
      for (const j of data.jobs || []) {
        out.push({
          sourceJobId: j.id,
          title: j.jobTitle,
          company: j.companyName,
          companyLogo: j.companyLogo,
          location: j.jobGeo,
          eligibilityText: j.jobGeo,
          remote: true,
          employmentType: [].concat(j.jobType || []).join(', '),
          seniority: j.jobLevel,
          salaryMin: num(j.salaryMin ?? j.annualSalaryMin),
          salaryMax: num(j.salaryMax ?? j.annualSalaryMax),
          salaryCurrency: j.salaryCurrency,
          salaryPeriod: j.salaryPeriod || (j.annualSalaryMax ? 'year' : null),
          tags: [].concat(j.jobIndustry || []),
          descriptionHtml: j.jobDescription || j.jobExcerpt,
          url: j.url,
          postedAt: j.pubDate,
        });
      }
      await sleep(500);
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
export const himalayas = {
  key: 'himalayas',
  name: 'Himalayas',
  website: 'https://himalayas.app',
  endpoint: 'https://himalayas.app/jobs/api/search?q=<keyword>&country=India',
  docs: 'https://himalayas.app/api',
  type: 'Public JSON API',
  markets: ['remote_india', 'remote_global'],
  minIntervalMinutes: 360,
  usesKeywords: true,
  terms: 'Free API. Link back to the Himalayas job page. Search returns 20 results per page.',
  async fetch({ keywords }) {
    const out = [];
    const terms = keywords.slice(0, 5);
    const map = (j) => {
      const restrictions = j.locationRestrictions || [];
      const tz = j.timezoneRestrictions || [];
      return {
        sourceJobId: j.guid || j.applicationLink,
        title: j.title,
        company: j.companyName,
        companyLogo: j.companyLogo,
        location: restrictions.length ? restrictions.join(', ') : 'Worldwide',
        eligibilityText: restrictions.length ? restrictions.join(', ') : 'Worldwide',
        remote: true,
        // Himalayas gives an explicit country list: empty = worldwide. (Lists containing India are
        // classified as remote_india automatically.) A timezone window including IST also counts.
        indiaEligible: restrictions.length === 0 || tz.includes(5.5) ? true : false,
        employmentType: j.employmentType,
        seniority: (j.seniority || []).join(', '),
        salaryMin: num(j.minSalary),
        salaryMax: num(j.maxSalary),
        salaryCurrency: j.currency,
        salaryPeriod: j.salaryPeriod,
        tags: (j.categories || []).map((c) => c.replace(/-/g, ' ')).slice(0, 8),
        descriptionHtml: j.description,
        url: j.applicationLink || j.guid,
        postedAt: j.pubDate,
      };
    };
    for (const q of terms) {
      for (const [country, page] of [['India', 1], ['India', 2], ['', 1]]) {
        const url = `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}${country ? `&country=${country}` : ''}&page=${page}`;
        const data = await getJson(url);
        out.push(...(data.jobs || []).map(map));
        await sleep(400);
        if (!data.jobs?.length || data.jobs.length < 20) break;
      }
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
export const arbeitnow = {
  key: 'arbeitnow',
  name: 'Arbeitnow',
  website: 'https://www.arbeitnow.com',
  endpoint: 'https://www.arbeitnow.com/api/job-board-api',
  docs: 'https://www.arbeitnow.com/blog/job-board-api',
  type: 'Public JSON API',
  markets: ['remote_global'],
  minIntervalMinutes: 360,
  terms: 'Free API, please do not abuse. Link back to Arbeitnow. Mostly Europe/Germany — only remote roles are kept.',
  async fetch() {
    const out = [];
    for (let page = 1; page <= 2; page += 1) {
      const data = await getJson(`${this.endpoint}?page=${page}`);
      for (const j of data.data || []) {
        if (!j.remote) continue; // on-site EU roles are not useful here
        const loc = cleanLine(j.location);
        out.push({
          sourceJobId: j.slug,
          title: j.title,
          company: j.company_name,
          location: loc ? `Remote · ${loc}` : 'Remote',
          eligibilityText: loc,
          remote: true,
          // Arbeitnow remote roles normally need EU residency / work permit.
          indiaEligible: /worldwide|anywhere|global/i.test(loc) ? true : false,
          employmentType: (j.job_types || []).join(', '),
          tags: j.tags,
          descriptionHtml: j.description,
          url: j.url,
          postedAt: j.created_at,
        });
      }
      if (!data.links?.next) break;
      await sleep(500);
    }
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
const ROLE_RX = /(engineer|developer|programmer|sde|swe|full[\s-]?stack|back[\s-]?end|front[\s-]?end|devops|sre|architect)/i;

export const hackernews = {
  key: 'hackernews',
  name: 'Hacker News — Who is hiring?',
  website: 'https://news.ycombinator.com/submitted?id=whoishiring',
  endpoint: 'https://hn.algolia.com/api/v1/search?tags=comment,story_<id>',
  docs: 'https://hn.algolia.com/api',
  type: 'Public JSON API (Algolia HN Search)',
  markets: ['remote_global', 'remote_india', 'india_office'],
  minIntervalMinutes: 720,
  terms: 'Public API. Each job is a comment in the monthly "Ask HN: Who is hiring?" thread — link to the comment.',
  async fetch() {
    const stories = await getJson(
      'https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10',
    );
    const story = (stories.hits || []).find((h) => /^ask hn: who is hiring/i.test(h.title || ''));
    if (!story) return [];
    const data = await getJson(
      `https://hn.algolia.com/api/v1/search?tags=comment,story_${story.objectID}&hitsPerPage=1000`,
    );
    const out = [];
    for (const c of data.hits || []) {
      if (String(c.parent_id) !== String(story.objectID) || !c.comment_text) continue; // top-level only
      const firstLine = cleanLine(String(c.comment_text).split(/<p>/i)[0], 400);
      const parts = firstLine.split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length < 2) continue;
      const company = parts[0].replace(/\(https?:\/\/[^)]+\)/g, '').trim();
      const title = parts.find((p, i) => i > 0 && ROLE_RX.test(p)) || '';
      if (!title) continue;
      const location = parts.filter((p) => p !== title && p !== parts[0]).join(' | ');
      const isRemote = /(?<![a-z])remote(?![a-z])/i.test(firstLine);
      out.push({
        sourceJobId: c.objectID,
        title: title.slice(0, 200),
        company: company.slice(0, 120),
        location: location.slice(0, 300) || (isRemote ? 'Remote' : ''),
        eligibilityText: location,
        remote: isRemote,
        descriptionHtml: c.comment_text,
        url: `https://news.ycombinator.com/item?id=${c.objectID}`,
        postedAt: c.created_at,
      });
    }
    return out;
  },
};


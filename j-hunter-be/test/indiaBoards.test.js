// Instahyre, Cutshort and Wellfound connectors and the robots.txt rules, with saved snippets of the
// sites' data (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowed, parseRobots } from '../utils/robots.js';
import {
  cutshortJobs,
  cutshortSlug,
  isBotCheck,
  jsonLdJobPosting,
  mapCutshort,
  mapInstahyre,
  mapWellfound,
  nextData,
  wellfoundJobs,
  wellfoundRoles,
  withInstahyreDetail,
} from '../modules/source/connectors/indiaBoards.js';
import { normalizeJob } from '../modules/refresh/service/aggregatorService.js';

const SRC = { key: 'test', name: 'Test', applyMaxAge: false };
const page = (data) => `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;

// --- robots.txt ----------------------------------------------------------------------------------

test('robots.txt: the * group, longest match wins, wildcards and crawl-delay', () => {
  const r = parseRobots(`User-agent: Yandex
Disallow: /

User-agent: *
Disallow: /search
Disallow: /*?jobId=*
Allow: /search/public
Crawl-delay: 10`);
  assert.equal(r.delaySec, 10);
  assert.equal(isAllowed(r.rules, '/role/l/full-stack-engineer/india'), true);
  assert.equal(isAllowed(r.rules, '/search'), false);
  assert.equal(isAllowed(r.rules, '/search/public/x'), true);
  assert.equal(isAllowed(r.rules, '/jobs/1?jobId=5'), false);
  assert.equal(isAllowed(r.rules, '/jobs/1-software-engineer'), true);
});

test('robots.txt: a group naming J-Hunter beats *, and an empty file allows everything', () => {
  const r = parseRobots('User-agent: *\nDisallow:\n\nUser-agent: J-Hunter\nDisallow: /private');
  assert.equal(isAllowed(r.rules, '/private/x'), false);
  assert.equal(isAllowed(r.rules, '/jobs'), true);
  assert.equal(isAllowed(parseRobots('').rules, '/anything'), true);
  assert.equal(isAllowed(parseRobots('User-agent: *\nDisallow: /*.pdf$').rules, '/a.pdf'), false);
  assert.equal(isAllowed(parseRobots('User-agent: *\nDisallow: /*.pdf$').rules, '/a.pdf.html'), true);
});

// --- page helpers --------------------------------------------------------------------------------

test('nextData, JSON-LD JobPosting and bot-check detection', () => {
  assert.deepEqual(nextData(page({ a: 1 })), { a: 1 });
  assert.equal(nextData('<html></html>'), null);
  const html = `<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Node.js Developer"}</script>`;
  assert.equal(jsonLdJobPosting(html).title, 'Node.js Developer');
  assert.equal(jsonLdJobPosting('<p>none</p>'), null);
  assert.equal(isBotCheck('<title>Just a moment...</title><script src="/cdn-cgi/challenge-platform/h/b/x"></script>'), true);
  assert.equal(isBotCheck(page({ props: {} })), false);
});

// --- Instahyre -----------------------------------------------------------------------------------

const INSTAHYRE_ROW = {
  id: 424095,
  title: 'Node.js Developer',
  employer: { company_name: 'Barq', profile_image_src: 'https://media.instahyre.com/x.webp' },
  locations: 'Bangalore,Work From Home',
  keywords: ['Express', 'JavaScript', 'Node'],
  public_url: 'https://www.instahyre.com/job-424095-node-js-developer-at-barq-bangalore/',
};

test('an Instahyre work-from-home job is remote in India', () => {
  const raw = mapInstahyre(INSTAHYRE_ROW);
  assert.equal(raw.company, 'Barq');
  assert.equal(raw.location, 'Remote (India) / Bangalore');
  assert.deepEqual(raw.tags, ['Express', 'JavaScript', 'Node']);
  const row = normalizeJob(SRC, raw);
  assert.equal(row.market, 'remote_india');
});

test('an Instahyre office job, then its job page adds the description and date', () => {
  const raw = mapInstahyre({ ...INSTAHYRE_ROW, locations: 'Pune' });
  const full = withInstahyreDetail(raw, {
    '@type': 'JobPosting',
    description: '<html><body><p>3+ years of experience with Node.js</p></body></html>',
    datePosted: '2026-11-20',
    employmentType: 'FULL_TIME',
    jobLocation: [{ address: { addressLocality: 'Pune', addressCountry: 'India' } }],
  });
  assert.equal(full.postedAt, '2026-11-20');
  assert.equal(full.employmentType, 'Full-time');
  assert.ok(!/<html>/.test(full.descriptionHtml));
  const row = normalizeJob(SRC, full);
  assert.equal(row.market, 'india_office');
  assert.match(row.descriptionText, /3\+ years/);
  assert.equal(withInstahyreDetail(raw, null), raw);
});

// --- Cutshort ------------------------------------------------------------------------------------

const CUTSHORT_JOB = {
  _id: '6b0845ec7969e29ddc56f494',
  publicUrl: 'https://cutshort.io/job/Full-Stack-Developer-Hyderabad-Quanteon',
  headline: 'Full Stack Developer (MERN)',
  allSkills: ['React.js', 'NodeJS (Node.js)', 'MongoDB'],
  salaryRange: { currency: 'INR', min: 750000, max: 2500000 },
  locations: ['Hyderabad'],
  companyDetails: { name: 'Quanteon Solutions', logo: 'https://cdnv2.cutshort.io/logo.png' },
  expRange: { min: 3, max: 5 },
  sanitizedComment: '<p>Build with React and Node.js.</p>',
  roleTypes: ['full_time'],
  remoteType: 'remote_not_okay',
};

test('cutshortJobs finds the list in the page data', () => {
  const data = { props: { pageProps: { dehydratedState: { queries: [{ state: { data: { data: { pageData: { jobs: [CUTSHORT_JOB] } } } } }] } } } };
  assert.equal(cutshortJobs(nextData(page(data))).length, 1);
  assert.deepEqual(cutshortJobs({}), []);
});

test('a Cutshort office job keeps salary, experience and description', () => {
  const raw = mapCutshort(CUTSHORT_JOB);
  assert.equal(raw.company, 'Quanteon Solutions');
  assert.equal(raw.employmentType, 'Full-time');
  const row = normalizeJob(SRC, raw);
  assert.equal(row.market, 'india_office');
  assert.equal(row.salaryMin, 750000);
  assert.equal(row.salaryCurrency, 'INR');
  assert.match(row.descriptionText, /Experience: 3 - 5 years/);
});

test('a Cutshort remote-only job with no city is remote in India', () => {
  const row = normalizeJob(SRC, mapCutshort({ ...CUTSHORT_JOB, locations: [], remoteType: 'remote_only' }));
  assert.equal(row.market, 'remote_india');
  assert.equal(row.workMode, 'remote');
});

test('cutshortSlug uses Cutshort page names, and skips "Full Stack"', () => {
  assert.equal(cutshortSlug('Node.js'), 'nodejs');
  assert.equal(cutshortSlug('React'), 'reactjs');
  assert.equal(cutshortSlug('FastAPI'), 'python');
  assert.equal(cutshortSlug('Python developer'), 'python');
  assert.equal(cutshortSlug('MERN'), 'mern-stack');
  assert.equal(cutshortSlug('Full Stack'), null);
  assert.equal(cutshortSlug('Golang'), 'golang');
});

// --- Wellfound -----------------------------------------------------------------------------------

const WELLFOUND_DATA = {
  props: {
    pageProps: {
      apolloState: {
        data: {
          'StartupResult:1': { __typename: 'StartupResult', name: 'Fuze', logoUrl: 'https://photos.wellfound.com/f.png', highConcept: 'Digital assets', highlightedJobListings: [{ __ref: 'JobListingSearchResult:9' }] },
          'JobListingSearchResult:9': {
            __typename: 'JobListingSearchResult',
            id: '9',
            slug: 'software-engineer',
            title: 'Software Engineer',
            jobType: 'full-time',
            remote: true,
            locationNames: ['Dubai', 'Bengaluru', 'Bengaluru'],
            acceptedRemoteLocationNames: ['India', 'Europe'],
            compensation: '₹14.4L – ₹18L • No equity',
            yearsExperienceMin: 4,
            yearsExperienceMax: null,
            liveStartAt: 1793169764,
            primaryRoleTitle: 'Engineering',
          },
          'JobListingSearchResult:10': { __typename: 'JobListingSearchResult', id: '10', slug: 'backend', title: 'Backend Engineer', remote: false, locationNames: ['San Francisco'] },
        },
      },
    },
  },
};

test('wellfoundJobs pairs each listing with its company', () => {
  const list = wellfoundJobs(WELLFOUND_DATA);
  assert.equal(list.length, 2);
  assert.equal(list.find((x) => x.job.id === '9').company.name, 'Fuze');
  assert.equal(list.find((x) => x.job.id === '10').company, null);
});

test('a Wellfound remote job open to India, and an on-site job abroad that is dropped', () => {
  const [remote, abroad] = wellfoundJobs(WELLFOUND_DATA).map(mapWellfound);
  assert.equal(remote.url, 'https://wellfound.com/jobs/9-software-engineer');
  assert.equal(remote.location, 'Remote / Dubai / Bengaluru');
  const row = normalizeJob(SRC, remote);
  assert.equal(row.market, 'remote_india');
  assert.equal(row.company, 'Fuze');
  assert.equal(row.salaryText, '₹14.4L – ₹18L • No equity');
  assert.equal(row.descriptionText, 'Experience: 4+ years');
  assert.ok(row.postedAt instanceof Date);
  assert.equal(normalizeJob(SRC, abroad), null);
});

test('wellfoundRoles turns titles and keywords into role pages', () => {
  assert.deepEqual(wellfoundRoles(['MERN', 'Full Stack', 'Node.js', 'React', 'Software Engineer']), [
    'full-stack-engineer',
    'backend-engineer',
    'frontend-engineer',
    'software-engineer',
  ]);
  assert.deepEqual(wellfoundRoles([]), ['software-engineer']);
});

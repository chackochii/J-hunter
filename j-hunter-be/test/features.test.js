// Company-board URLs, the browser import and resume reading. Importing these modules defines the
// database models but never connects, so no database is needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameFromSlug, parseBoardUrl } from '../modules/company/service/companyService.js';
import { workdayPostedOn, workdayUrls } from '../modules/source/connectors/moreBoards.js';
import { COMPANY_ATS } from '../modules/source/connectors/index.js';
import { COMPANY_BOARDS } from '../config/companies.js';
import { IMPORT_SOURCE, cleanJobUrl, siteName } from '../modules/job/service/importService.js';
import { normalizeJob } from '../modules/refresh/service/aggregatorService.js';
import { analyzeResume, experienceFromDates, extractText, guessName, statedExperience } from '../modules/profile/service/resumeService.js';
import { findSkills } from '../modules/job/service/skills.js';

// --- company boards --------------------------------------------------------------------------------

test('parseBoardUrl recognises each careers board from its URL', () => {
  const cases = {
    'https://boards.greenhouse.io/stripe/jobs/123': { ats: 'greenhouse', slug: 'stripe' },
    'job-boards.greenhouse.io/groww': { ats: 'greenhouse', slug: 'groww' },
    'https://boards.greenhouse.io/embed/job_board?for=okta': { ats: 'greenhouse', slug: 'okta' },
    'https://jobs.lever.co/cred/abc-123': { ats: 'lever', slug: 'cred' },
    'https://jobs.ashbyhq.com/notion': { ats: 'ashby', slug: 'notion' },
    'https://jobs.smartrecruiters.com/Freshworks/744000-engineer': { ats: 'smartrecruiters', slug: 'Freshworks' },
    'https://atlys.recruitee.com/o/backend-engineer': { ats: 'recruitee', slug: 'atlys' },
    'https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite/job/India-Pune/X_JR1': {
      ats: 'workday',
      slug: 'nvidia.wd5/NVIDIAExternalCareerSite',
    },
    'https://paypal.wd1.myworkdayjobs.com/jobs': { ats: 'workday', slug: 'paypal.wd1/jobs' },
  };
  for (const [url, expected] of Object.entries(cases)) assert.deepEqual(parseBoardUrl(url), expected, url);
});

test('parseBoardUrl refuses other sites and malformed ids', () => {
  for (const url of ['https://www.linkedin.com/jobs/view/1', 'https://example.com/careers', 'not a url', '', 'https://jobs.lever.co/', 'https://jobs.lever.co/a b']) {
    assert.equal(parseBoardUrl(url), null, url);
  }
});

test('every built-in company belongs to a connector and has a well-formed id', () => {
  const keys = COMPANY_ATS.map((s) => s.key);
  assert.deepEqual(Object.keys(COMPANY_BOARDS).sort(), [...keys].sort());
  for (const c of COMPANY_BOARDS.workday) assert.ok(workdayUrls(c.slug), c.slug);
  for (const s of COMPANY_ATS) assert.equal(typeof s.fetchCompany, 'function', s.key);
});

test('workday helpers', () => {
  assert.deepEqual(workdayUrls('nvidia.wd5/NVIDIAExternalCareerSite'), {
    api: 'https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite',
    site: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite',
  });
  assert.equal(workdayUrls('evil.com/x'), null);
  const now = Date.UTC(2026, 11, 1);
  assert.equal(workdayPostedOn('Posted 12 Days Ago', now).toISOString().slice(0, 10), '2026-11-19');
  assert.equal(workdayPostedOn('Posted 30+ Days Ago', now).toISOString().slice(0, 10), '2026-11-01');
  assert.equal(workdayPostedOn('Posted Today', now).toISOString().slice(0, 10), '2026-12-01');
  assert.equal(workdayPostedOn(''), null);
});

test('nameFromSlug makes a readable name', () => {
  assert.equal(nameFromSlug('pocket-fm'), 'Pocket Fm');
  assert.equal(nameFromSlug('nvidia.wd5/NVIDIAExternalCareerSite'), 'Nvidia');
});

// --- browser import --------------------------------------------------------------------------------

test('cleanJobUrl keeps the lasting link and drops tracking', () => {
  assert.equal(
    cleanJobUrl('https://www.linkedin.com/jobs/search/?currentJobId=4123456789&keywords=mern&refId=abc'),
    'https://www.linkedin.com/jobs/view/4123456789',
  );
  assert.equal(cleanJobUrl('https://in.linkedin.com/jobs/view/node-js-developer-at-acme-4123456789?trk=x'), 'https://www.linkedin.com/jobs/view/4123456789');
  assert.equal(cleanJobUrl('https://in.indeed.com/viewjob?jk=abc123&from=serp&vjs=3'), 'https://in.indeed.com/viewjob?jk=abc123');
  assert.equal(
    cleanJobUrl('https://www.naukri.com/job-listings-node-developer-acme-pune-2-to-5-years-011226?src=jobsearch&sid=1&xp=2#top'),
    'https://www.naukri.com/job-listings-node-developer-acme-pune-2-to-5-years-011226?xp=2',
  );
  assert.equal(cleanJobUrl('javascript:alert(1)'), '');
  assert.equal(cleanJobUrl('nonsense'), '');
});

test('siteName names the job site', () => {
  assert.equal(siteName('https://in.linkedin.com/jobs/view/1'), 'LinkedIn');
  assert.equal(siteName('https://www.naukri.com/job-listings-x'), 'Naukri');
  assert.equal(siteName('https://careers.acme.io/jobs/1'), 'careers.acme.io');
});

test('an imported job is kept whatever the role, a fetched one must be a developer role', () => {
  const raw = { title: 'Product Manager', company: 'Acme', location: 'Pune, India', url: 'https://example.com/j/1' };
  assert.equal(normalizeJob({ key: 'x', name: 'X' }, raw), null);
  const row = normalizeJob(IMPORT_SOURCE, { ...raw, via: 'Naukri (saved from browser)' });
  assert.equal(row.market, 'india_office');
  assert.equal(row.source, 'import');
  assert.deepEqual(row.sources, [{ key: 'import', name: 'Naukri (saved from browser)', url: raw.url }]);
});

test('an imported on-site job outside India has no bucket', () => {
  assert.equal(normalizeJob(IMPORT_SOURCE, { title: 'Node.js Developer', company: 'Acme', location: 'Berlin, Germany', url: 'https://example.com/j/2' }), null);
});

// --- resume ----------------------------------------------------------------------------------------

const RESUME = `ASHA VERMA
asha@example.com | +91 90000 00000 | Bengaluru

Summary
Full stack developer building React and Node.js products.

Work Experience
Software Engineer, Acme Technologies          Jan 2023 – Present
- Built REST APIs with Node.js, Express and MongoDB. React front end with Redux.
- Deployed on AWS with Docker.
Junior Developer, Beta Labs                   Jul 2021 - Dec 2022
- React, JavaScript, Python and FastAPI services. PostgreSQL.

Education
B.Tech Computer Science, XYZ University       2017 - 2021

Skills
React, Node.js, JavaScript, TypeScript, Python, React Native (basic)
`;
const NOW = new Date(2026, 11, 1);

test('experienceFromDates adds up the work history and leaves out education', () => {
  const { months, ranges } = experienceFromDates(RESUME, NOW);
  assert.deepEqual(ranges, [{ from: '2021-07', to: '2026-12' }]);
  assert.equal(months, 66);
});

test('experienceFromDates merges overlapping jobs and reads numeric and year-only dates', () => {
  const text = 'Experience\nA  03/2020 - 06/2021\nB  01/2021 to 12/2021\nC  2023 - 2024\n';
  const { months, ranges } = experienceFromDates(text, NOW);
  assert.deepEqual(ranges, [{ from: '2020-03', to: '2021-12' }, { from: '2023-01', to: '2024-01' }]);
  assert.equal(months, 22 + 13);
});

test('statedExperience reads the figure written in the resume', () => {
  assert.equal(statedExperience('Developer with 3.5 years of experience in MERN'), 3.5);
  assert.equal(statedExperience('4+ yrs exp. Earlier: 2 years of experience in support'), 4);
  assert.equal(statedExperience('No figure here'), null);
});

test('guessName finds the name line', () => {
  assert.equal(guessName(RESUME), 'Asha Verma');
  assert.equal(guessName('Resume\nRahul K. Sharma\nrahul@example.com'), 'Rahul K. Sharma');
  assert.equal(guessName('Senior Software Engineer\n12 Main Street'), null);
});

test('findSkills reads skills from text and keeps React and React Native apart', () => {
  const labels = findSkills(RESUME).map((s) => s.label);
  for (const s of ['React', 'Node.js', 'Express', 'MongoDB', 'Python', 'FastAPI', 'PostgreSQL', 'AWS', 'Docker', 'React Native']) {
    assert.ok(labels.includes(s), `${s} in ${labels}`);
  }
  assert.ok(!labels.includes('Java'));
  assert.equal(findSkills('React Native only').some((s) => s.label === 'React'), false);
});

test('analyzeResume suggests years, name and skills, and marks the ones already in the profile', () => {
  const out = analyzeResume(RESUME, { skills: [{ name: 'ReactJS', core: true }, { name: 'Kafka', core: false }] }, NOW);
  assert.equal(out.name, 'Asha Verma');
  assert.equal(out.years.stated, null);
  assert.equal(out.years.fromDates, 5.5);
  assert.equal(out.years.suggested, 6);
  const by = Object.fromEntries(out.skills.map((s) => [s.name, s]));
  assert.equal(by.React.inProfile, true);
  assert.equal(by['Node.js'].inProfile, false);
  assert.equal(by.React.suggestCore, true);
  assert.equal(by.AWS.suggestCore, false);
  assert.ok(out.skills[0].mentions >= out.skills.at(-1).mentions);
});

test('extractText reads plain text and refuses unknown binary files', async () => {
  assert.equal(await extractText(Buffer.from('Hello resume')), 'Hello resume');
  await assert.rejects(extractText(Buffer.from([0x00, 0x01, 0x02, 0x03])), /Unsupported file/);
  await assert.rejects(extractText(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2])), /\.doc files are not supported/);
  await assert.rejects(extractText(Buffer.alloc(0)), /No file received/);
});

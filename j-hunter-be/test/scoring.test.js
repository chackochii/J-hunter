import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScorer, parseExperience } from '../modules/job/service/scoring.js';

const profile = {
  yearsExperience: 3,
  skills: [
    { name: 'React', core: true },
    { name: 'Node.js', core: true },
    { name: 'MongoDB', core: true },
    { name: 'TypeScript', core: false },
  ],
  preferredTitles: ['Full Stack', 'MERN'],
  avoidKeywords: ['WordPress', 'SAP'],
  preferredCities: ['Bengaluru'],
};
const score = buildScorer(profile);
const job = (over = {}) => ({
  title: 'Full Stack Developer',
  descriptionText: '',
  tags: [],
  market: 'remote_india',
  location: 'Remote',
  postedAt: new Date(),
  ...over,
});

test('parseExperience reads the common phrasings', () => {
  assert.deepEqual(parseExperience('3+ years of experience in React'), { min: 3, max: null });
  assert.deepEqual(parseExperience('Experience: 2-5 Yrs'), { min: 2, max: 5 });
  assert.deepEqual(parseExperience('minimum 4 years'), { min: 4, max: null });
  assert.deepEqual(parseExperience('experience of 3 to 6 years'), { min: 3, max: 6 });
  assert.equal(parseExperience('No years are mentioned here'), null);
});

test('parseExperience ignores company history and keeps the largest minimum', () => {
  assert.equal(parseExperience('We have 15 years of experience serving clients'), null);
  assert.equal(parseExperience('5+ years experience overall, 2+ years experience with React').min, 5);
});

test('the scorer returns the parsed experience range for the filter columns', () => {
  assert.deepEqual(score(job({ descriptionText: 'Experience: 2-4 Yrs' })).exp, { min: 2, max: 4 });
  assert.equal(score(job()).exp, null);
});

test('experience inside your range scores full points, a big stretch scores none', () => {
  const fits = score(job({ descriptionText: 'Experience: 2-4 Yrs' })).details.breakdown.experience;
  const stretch = score(job({ descriptionText: '8+ years of experience' })).details.breakdown.experience;
  assert.equal(fits, 20);
  assert.equal(stretch, 0);
});

test('a core skill in the title gives full role points', () => {
  const d = score(job({ title: 'React Developer' })).details;
  assert.equal(d.breakdown.role, 20);
  assert.ok(d.matched.includes('React'));
});

test('skill aliases are recognised (nodejs, mongoose)', () => {
  const d = score(job({ descriptionText: 'We use nodejs and mongoose daily' })).details;
  assert.ok(d.matched.includes('Node.js'));
  assert.ok(d.matched.includes('MongoDB'));
});

test('avoid-keywords: −5 in the title, −2 in the description, never more than −5 in total', () => {
  const p = (over) => score(job(over)).details.breakdown.penalty;
  assert.equal(p({ title: 'WordPress Developer' }), 5);
  assert.equal(p({ descriptionText: 'Some WordPress work' }), 2);
  assert.equal(p({ descriptionText: 'WordPress and SAP' }), 4);
  assert.equal(p({ title: 'WordPress Developer', descriptionText: 'and SAP' }), 5);
  assert.equal(p({}), 0);
});

test('preferred city bonus is +5, only for office jobs', () => {
  const b = (over) => score(job(over)).details.breakdown.bonus;
  assert.equal(b({ market: 'india_office', location: 'Bengaluru, Karnataka' }), 5);
  assert.equal(b({ market: 'india_office', location: 'Pune' }), 0);
  assert.equal(b({ market: 'remote_india', location: 'Bengaluru' }), 0);
});

test('scores stay between 0 and 100', () => {
  const best = score(job({ title: 'React Node.js MongoDB Full Stack Developer', descriptionText: 'React, Node.js, MongoDB, TypeScript. Experience: 2-4 Yrs' }));
  const worst = score(job({ title: 'WordPress SAP Consultant', descriptionText: '12+ years of experience', postedAt: new Date('2020-01-01') }));
  assert.ok(best.score <= 100 && best.score >= 90, `best ${best.score}`);
  assert.ok(worst.score >= 0 && worst.score <= 20, `worst ${worst.score}`);
});

const LONG = 'You will build and run our web platform with a small product team. ';

test('"React" does not match "React Native", which counts as a technology you lack', () => {
  const d = score(job({ title: 'React Native Developer', descriptionText: `${LONG}React Native apps for iOS and Android.` })).details;
  assert.ok(!d.matched.includes('React'));
  assert.ok(d.missingStack.includes('React Native'));
  assert.equal(d.breakdown.skills, 0);
  assert.equal(d.breakdown.role, 8);
});

test('a job that names both React and React Native still matches React', () => {
  const d = score(job({ descriptionText: `${LONG}React on the web, React Native on mobile.` })).details;
  assert.ok(d.matched.includes('React'));
  assert.ok(d.missingStack.includes('React Native'));
});

test('skills score falls as the job asks for more that you do not list', () => {
  const own = `${LONG}React, Node.js and MongoDB.`;
  const full = score(job({ descriptionText: own })).details;
  const mixed = score(job({ descriptionText: `${own} Also Java, Spring Boot, Angular and Kafka.` })).details;
  const other = score(job({ title: 'Java Developer', descriptionText: `${LONG}Java, Spring Boot. Some React.` })).details;
  assert.equal(full.coverage, 100);
  assert.equal(full.breakdown.skills, 50);
  assert.deepEqual(full.missingStack, []);
  assert.ok(mixed.coverage < 80 && mixed.coverage > 50, `mixed ${mixed.coverage}`);
  assert.ok(mixed.breakdown.skills < full.breakdown.skills);
  assert.deepEqual([...mixed.missingStack].sort(), ['Angular', 'Java', 'Kafka', 'Spring Boot']);
  assert.ok(other.breakdown.skills <= 8, `other ${other.breakdown.skills}`);
  assert.equal(other.missingStack[0], 'Java');
});

test('one minor skill is weak evidence, however clean the match', () => {
  const d = score(job({ title: 'Solutions Architect', descriptionText: `${LONG}You know TypeScript.` })).details;
  assert.equal(d.coverage, 100);
  assert.ok(d.breakdown.skills <= 6, `skills ${d.breakdown.skills}`);
});

test('a job without a description is marked as scored on the title only', () => {
  const bare = score(job({ title: 'React Developer' })).details;
  const described = score(job({ title: 'React Developer', descriptionText: `${LONG}React.` })).details;
  assert.equal(bare.titleOnly, true);
  assert.equal(bare.coverage, 75);
  assert.ok(bare.reasons.some((r) => r.startsWith('Scored on the title only')));
  assert.equal(described.titleOnly, false);
  assert.ok(bare.breakdown.skills < described.breakdown.skills);
});

test('a technology implied by one of your skills is not counted as missing', () => {
  const sqlOnly = buildScorer({ ...profile, skills: [...profile.skills, { name: 'SQL', core: false }] });
  const d = sqlOnly(job({ descriptionText: `${LONG}React with PostgreSQL.` })).details;
  assert.ok(!d.missingStack.includes('PostgreSQL'));
});

test('skill names typed differently map to the same catalogue entry', () => {
  const s = buildScorer({ ...profile, skills: [{ name: 'NodeJS', core: true }, { name: 'Postgres', core: false }] });
  const d = s(job({ descriptionText: `${LONG}Node.js services on PostgreSQL.` })).details;
  assert.deepEqual(d.matched, ['NodeJS', 'Postgres']);
});

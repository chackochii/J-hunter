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

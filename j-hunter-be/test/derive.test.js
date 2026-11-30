import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSalaryText, salaryLpa } from '../modules/job/service/derive.js';

const fx = { USD: 88, EUR: 100 };
const lpa = (job) => salaryLpa(job, fx);

test('INR per year and per month', () => {
  assert.deepEqual(lpa({ salaryMin: 600_000, salaryMax: 900_000, salaryCurrency: 'INR', salaryPeriod: 'year' }), { min: 6, max: 9 });
  assert.deepEqual(lpa({ salaryMin: 50_000, salaryMax: null, salaryCurrency: 'INR', salaryPeriod: 'monthly' }), { min: 6, max: null });
  assert.deepEqual(lpa({ salaryMin: 400_000, salaryMax: 600_000, salaryCurrency: 'INR', salaryPeriod: 'annual' }), { min: 4, max: 6 });
});

test('other currencies use the exchange rate, hourly pay is a 2080-hour year', () => {
  assert.deepEqual(lpa({ salaryMin: 20, salaryMax: 25, salaryCurrency: 'USD', salaryPeriod: 'hourly' }), { min: 36.6, max: 45.8 });
  assert.deepEqual(lpa({ salaryMin: 100_000, salaryCurrency: 'USD', salaryPeriod: 'yearly' }), { min: 88, max: null });
});

test('a missing period is guessed from the amount', () => {
  assert.equal(lpa({ salaryMin: 25_000, salaryCurrency: 'INR' }).min, 3); // a month
  assert.equal(lpa({ salaryMin: 1_200_000, salaryCurrency: 'INR' }).min, 12); // a year
  assert.equal(lpa({ salaryMin: 120_000, salaryCurrency: 'USD' }).min, 105.6); // a year
});

test('unknown currencies and implausible values give nothing', () => {
  assert.deepEqual(lpa({ salaryMin: 50_000, salaryCurrency: 'XYZ', salaryPeriod: 'year' }), { min: null, max: null });
  assert.deepEqual(lpa({ salaryMin: 5_000_000, salaryCurrency: 'USD', salaryPeriod: 'year' }), { min: null, max: null });
  assert.deepEqual(lpa({}), { min: null, max: null });
});

test('salary text is read when there are no amounts', () => {
  assert.deepEqual(lpa({ salaryText: '$57K - $67K' }), { min: 50.2, max: 59 });
  assert.deepEqual(lpa({ salaryText: '$3.5k–$5k/month' }), { min: 37, max: 52.8 });
  assert.deepEqual(lpa({ salaryText: '₹56L – ₹73.5L • ₹24L – ₹31.5L Commission' }), { min: 56, max: 73.5 });
  assert.deepEqual(lpa({ salaryText: '₹40L – ₹1Cr • 0.06% – 0.25%' }), { min: 40, max: 100 });
  assert.deepEqual(lpa({ salaryText: 'INR 6-8 Lacs P.A.' }), { min: 6, max: 8 });
});

test('parseSalaryText gives up on text without a currency or amount', () => {
  assert.equal(parseSalaryText('Competitive'), null);
  assert.equal(parseSalaryText('6-8 LPA'), null); // no currency
  assert.equal(parseSalaryText(''), null);
});

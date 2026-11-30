// Values derived from a job for filtering: its salary in INR lakhs per year (LPA).
// The experience range comes from the scorer (scoring.js → parseExperience).
import { config } from '../../../config/env.js';

const PER_YEAR = { hour: 2080, day: 260, week: 52, month: 12, year: 1 };

function periodOf(text) {
  const p = String(text || '').toLowerCase().replace(/^per\s+/, '');
  if (!p) return null;
  if (/^(h|hr)/.test(p)) return 'hour';
  if (/^d/.test(p)) return 'day';
  if (/^w/.test(p)) return 'week';
  if (/^(mo|pm|p\.m)/.test(p)) return 'month';
  if (/^(y|yr|an|pa|p\.a)/.test(p)) return 'year';
  return null;
}

/** No period given: guess from the amount (₹25,000 is a month, ₹12,00,000 a year; $45 an hour). */
function guessPeriod(amount, currency) {
  if (currency === 'INR') return amount < 200_000 ? 'month' : 'year';
  if (amount < 500) return 'hour';
  if (amount < 20_000) return 'month';
  return 'year';
}

const SYMBOLS = { '$': 'USD', '₹': 'INR', '€': 'EUR', '£': 'GBP' };
const MULT = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, cr: 1e7, crore: 1e7, m: 1e6 };

/**
 * Reads the first amount or range from salary text: "$57K - $67K", "$3.5k–$5k/month",
 * "₹56L – ₹73.5L • …", "₹40L – ₹1Cr", "INR 6-8 Lacs P.A.". Returns null when it can't.
 */
export function parseSalaryText(text) {
  const s = String(text || '').split('•')[0].trim();
  if (!s) return null;
  const cur =
    SYMBOLS[s.match(/[$₹€£]/)?.[0]] || s.match(/\b(USD|INR|EUR|GBP|CAD|AUD|SGD)\b/i)?.[1]?.toUpperCase() || null;
  if (!cur) return null;
  const nums = [...s.matchAll(/(\d+(?:[.,]\d+)*)\s*(k|lakhs?|lacs?|l|cr|crore|m)?\b/gi)]
    .map(([, n, suffix]) => {
      const value = Number(n.replace(/,/g, ''));
      return { value, mult: suffix ? MULT[suffix.toLowerCase()] : null };
    })
    .filter((x) => x.value > 0)
    .slice(0, 2);
  if (!nums.length) return null;
  // "6-8 Lacs": the suffix on the last number applies to both.
  const shared = nums.at(-1).mult;
  const [min, max] = nums.map((x) => x.value * (x.mult || shared || 1));
  const periodText =
    s.match(/\/\s*(hour|hr|day|week|wk|month|mo|year|yr|annum)/i)?.[1] ||
    s.match(/\b(p\.?\s?a\.?|per\s+(?:hour|day|week|month|year|annum))/i)?.[1];
  return { min, max: max ?? null, currency: cur, period: periodOf(periodText) };
}

/** Salary in INR lakhs per year: { min, max } (each null when unknown or implausible). */
export function salaryLpa(job, fx = config.salaryFxInr) {
  let { salaryMin, salaryMax, salaryCurrency: currency, salaryPeriod: period } = job;
  if (!(Number(salaryMin) > 0) && !(Number(salaryMax) > 0)) {
    const parsed = parseSalaryText(job.salaryText);
    if (!parsed) return { min: null, max: null };
    ({ min: salaryMin, max: salaryMax, currency, period } = parsed);
  }
  const cur = String(currency || '').trim().toUpperCase();
  const rate = cur === 'INR' ? 1 : fx[cur];
  const values = [salaryMin, salaryMax].map(Number).filter((v) => Number.isFinite(v) && v > 0);
  if (!rate || !values.length) return { min: null, max: null };

  const per = periodOf(period) || guessPeriod(Math.max(...values), cur);
  const toLpa = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    const lpa = Math.round(((n * PER_YEAR[per] * rate) / 100_000) * 10) / 10;
    return lpa >= 0.5 && lpa <= 2000 ? lpa : null; // anything outside this is bad data
  };
  return { min: toLpa(salaryMin), max: toLpa(salaryMax) };
}

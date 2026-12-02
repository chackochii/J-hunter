// Display formatting for jobs: relative times, dates, salaries, score tones, eligibility badges.

export function timeAgo(value) {
  if (!value) return '';
  const s = (Date.now() - new Date(value).getTime()) / 1000;
  if (s < 60) return 'just now';
  const m = s / 60;
  if (m < 60) return `${Math.floor(m)}m ago`;
  const h = m / 60;
  if (h < 24) return `${Math.floor(h)}h ago`;
  const d = h / 24;
  if (d < 30) return `${Math.floor(d)}d ago`;
  const mo = d / 30;
  if (mo < 12) return `${Math.floor(mo)}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

/** "Nov 26, 2026": the date pill on job cards. */
export const formatShortDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const SYMBOL = { USD: '$', EUR: '€', GBP: '£', INR: '₹', CAD: 'C$', AUD: 'A$', SGD: 'S$' };

export function formatSalary(job) {
  const { salaryMin: min, salaryMax: max, salaryCurrency, salaryPeriod, salaryText } = job;
  if (!min && !max) return salaryText || '';
  const cur = (salaryCurrency || '').toUpperCase();
  const per = (salaryPeriod || '').toLowerCase();
  const yearly = !per || per.startsWith('y') || per.startsWith('annual');
  const values = [min, max].filter(Boolean);
  const range = values.length === 2 && values[0] === values[1] ? [values[0]] : values;

  if (cur === 'INR' && yearly) {
    const lpa = (v) => (v / 100000).toFixed(v >= 1_000_000 ? 0 : 1).replace(/\.0$/, '');
    return `₹${range.map(lpa).join('–')} LPA`;
  }
  const sym = SYMBOL[cur] ?? (cur ? `${cur} ` : '');
  const fmt = (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
  const suffix = yearly ? '/yr' : per.startsWith('mo') ? '/mo' : per.startsWith('h') ? '/hr' : per.startsWith('w') ? '/wk' : per.startsWith('d') ? '/day' : '';
  return `${sym}${range.map(fmt).join('–')}${suffix}`;
}

/** The salary converted to INR lakhs per year ("≈ ₹12–18 LPA"), or '' when it isn't known. */
export function formatLpa(job) {
  const values = [job.salaryMinLpa, job.salaryMaxLpa].filter((v) => v !== null && v !== undefined);
  if (!values.length) return '';
  const fmt = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  const range = values.length === 2 && fmt(values[0]) === fmt(values[1]) ? [values[0]] : values;
  return `≈ ₹${range.map(fmt).join('–')} LPA`;
}

export function scoreTone(score) {
  if (score >= 75) return 'great';
  if (score >= 55) return 'good';
  if (score >= 35) return 'fair';
  return 'low';
}

export function eligibilityBadge(job) {
  if (job.market !== 'remote_global') return null;
  if (job.indiaEligible === true) return { tone: 'good', text: 'Open to India' };
  if (job.indiaEligible === false) return { tone: 'bad', text: 'Region-restricted' };
  return { tone: 'muted', text: 'Region unclear' };
}


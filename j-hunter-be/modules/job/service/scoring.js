/**
 * Match score (0–100) of a job against the profile.
 *
 *   Skills       50  50 × evidence × coverage
 *                      evidence: your skills the job names (core skills count 3, ×1.3 when in the
 *                                title; other skills count 1), full at 9 points (three core skills)
 *                      coverage: the share of the job's stack you list. Technologies you don't list
 *                                count 3 in the title, 1 or 0.5 in the description (skills.js)
 *   Role/title   20  preferred title + a core skill in the title
 *   Experience   20  "X–Y years" parsed from the description, else seniority words in the title
 *   Freshness    10  how recently it was posted
 *   Bonus        +5  office job in a preferred city
 *   Penalty      −5  "avoid" keywords: −5 in the title, −2 in the description only (−5 at most in total)
 */

import { COMPILED, compileSkill, wordRx } from './skills.js';

const BONUS_MAX = 5;
const PENALTY_MAX = 5;
const AVOID_IN_TITLE = 5;
const AVOID_IN_BODY = 2;

// Your skills' points that count as full evidence of a match (three core skills).
const FULL_EVIDENCE = 9;
// A job with no description can't show its whole stack, so its coverage is capped.
const TITLE_ONLY_COVERAGE = 0.75;
const TITLE_ONLY_MAX_CHARS = 40;
// Weight of a technology you don't list when it is in the job title (in the description: its `stack` weight).
const MISSING_IN_TITLE = 3;

const SENIORITY = [
  { rx: /(?<![a-z])(staff|principal|distinguished|director|head of|vp|vice president|chief|cto)(?![a-z])/i, pts: 0, why: 'Very senior title' },
  { rx: /(?<![a-z])(lead|architect|manager)(?![a-z])/i, pts: 6, why: 'Lead/architect level title' },
  { rx: /(?<![a-z])(senior|sr\.?|iii|sde[\s-]?3|sde[\s-]?iii)(?![a-z])/i, pts: 11, why: 'Senior title (a stretch at your level, often 4–6 yrs)' },
  { rx: /(?<![a-z])(intern|internship|trainee|fresher|graduate|apprentice)(?![a-z])/i, pts: 3, why: 'Intern/fresher role' },
  { rx: /(?<![a-z])(junior|jr\.?|entry[\s-]level|associate)(?![a-z])/i, pts: 13, why: 'Junior/associate title' },
  { rx: /(?<![a-z])(sde[\s-]?2|sde[\s-]?ii|ii|mid[\s-]?level|intermediate)(?![a-z])/i, pts: 20, why: 'Mid-level title' },
];

// "3+ years of experience", "2-5 yrs exp", "minimum 4 years", "experience: 3 to 6 years"
const EXP_RXS = [
  /(\d{1,2})(?:\.\d)?\s*\+?\s*(?:(?:-|–|—|to)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs?)(?:'|’)?\s*(?:of\s+)?(?:[\w/.&+-]+\s+){0,4}?(?:experience|exp\b)/gi,
  /(?:experience|exp)\s*(?:of|:|-|–)?\s*(?:minimum|min\.?|at least)?\s*(\d{1,2})\s*\+?\s*(?:(?:-|–|—|to)\s*(\d{1,2})\s*)?(?:years?|yrs?)/gi,
  /(?:minimum|min\.?|at least)\s*(?:of\s*)?(\d{1,2})\s*\+?\s*(?:years?|yrs?)/gi,
];

export function parseExperience(text = '') {
  const found = [];
  for (const rx of EXP_RXS) {
    rx.lastIndex = 0;
    let m;
    while ((m = rx.exec(text)) && found.length < 6) {
      const min = Number(m[1]);
      const max = m[2] ? Number(m[2]) : null;
      // >12 is almost always company history ("15 years of experience serving clients"), not a requirement.
      if (min <= 12 && (max === null || (max >= min && max <= 20))) found.push({ min, max });
    }
  }
  if (!found.length) return null;
  // The main requirement is usually the largest minimum ("5+ yrs overall, 2+ yrs React" → 5).
  return found.reduce((a, b) => (b.min > a.min ? b : a));
}

function freshness(postedAt, firstSeenAt) {
  const d = postedAt || firstSeenAt;
  if (!d) return { pts: 4, why: null };
  const days = (Date.now() - new Date(d).getTime()) / 86_400_000;
  if (days <= 3) return { pts: 10, why: 'Posted in the last 3 days' };
  if (days <= 7) return { pts: 7, why: 'Posted this week' };
  if (days <= 14) return { pts: 4, why: null };
  if (days <= 30) return { pts: 2, why: null };
  return { pts: 0, why: 'Older than a month' };
}

/** Build a scorer for a profile. Returns `(job) => ({ score, exp, details })`. */
export function buildScorer(profile) {
  const years = Number(profile.yearsExperience) || 0;
  const skills = (profile.skills || []).filter((s) => s?.name).map(compileSkill);
  // The catalogue's other technologies: found in a job, they are part of its stack that you don't cover.
  const mine = new Set(skills.map((s) => s.key));
  const others = COMPILED.filter((c) => c.stack && !mine.has(c.id) && !c.impliedBy.some((id) => mine.has(id)));
  const titleRxs = (profile.preferredTitles || []).filter(Boolean).map(wordRx);
  const avoidRxs = (profile.avoidKeywords || []).filter(Boolean).map((k) => ({ k, rx: wordRx(k) }));
  const cityRxs = (profile.preferredCities || []).filter(Boolean).map(wordRx);
  const genericDevRx = /(?<![a-z])(engineer|developer|programmer|sde|swe)(?![a-z])/i;

  return function score(job) {
    const title = job.title || '';
    const body = `${(job.tags || []).join(' ')}\n${job.descriptionText || job.excerpt || ''}`;

    // --- skills ---
    const description = job.descriptionText || job.excerpt || '';
    const titleOnly = description.trim().length < TITLE_ONLY_MAX_CHARS && !(job.tags || []).length;
    const matchedKeys = new Set();
    const matched = [];
    let skillPts = 0;
    let coreInTitle = false;
    const tryMatch = (s, weak) => {
      const test = weak ? s.weakIn : s.in;
      const inTitle = test(title);
      if (!inTitle && !test(body)) return;
      matchedKeys.add(s.key);
      matched.push(s.name);
      skillPts += s.core ? 3 * (inTitle ? 1.3 : 1) : 1;
      if (s.core && inTitle) coreInTitle = true;
    };
    for (const s of skills) tryMatch(s, false);
    for (const s of skills) {
      if (!matchedKeys.has(s.key) && s.hasWeak && [...matchedKeys].some((k) => k.startsWith(s.weakIf))) tryMatch(s, true);
    }
    const missingCore = skills.filter((s) => s.core && !matchedKeys.has(s.key)).map((s) => s.name);

    // The part of the job's stack you don't list, heaviest first.
    const missing = [];
    for (const o of others) {
      if (o.in(title)) missing.push({ label: o.label, w: MISSING_IN_TITLE });
      else if (o.in(body)) missing.push({ label: o.label, w: o.stack });
    }
    missing.sort((a, b) => b.w - a.w);
    const missingPts = missing.reduce((sum, m) => sum + m.w, 0);
    let coverage = skillPts > 0 ? skillPts / (skillPts + missingPts) : 0;
    if (titleOnly) coverage = Math.min(coverage, TITLE_ONLY_COVERAGE);
    const evidence = Math.min(1, skillPts / FULL_EVIDENCE);
    const skillScore = Math.round(50 * coverage * evidence);

    // --- role / title ---
    let role = 0;
    if (genericDevRx.test(title)) role = 8;
    if (titleRxs.some((rx) => rx.test(title))) role = 14;
    if (coreInTitle) role = 20;

    // --- experience ---
    const reasons = [];
    let expPts;
    let expRequired = null;
    const exp = parseExperience(body);
    if (exp) {
      expRequired = exp.max !== null ? `${exp.min}–${exp.max}` : `${exp.min}+`;
      if (exp.max !== null && exp.max < years - 1) {
        expPts = 12;
        reasons.push(`Junior range (${expRequired} yrs)`);
      } else if (exp.min <= years) {
        expPts = 20;
        reasons.push(`Asks ${expRequired} yrs — fits your ${years} yrs`);
      } else if (exp.min === years + 1) {
        expPts = 16;
        reasons.push(`Slight stretch: asks ${expRequired} yrs`);
      } else if (exp.min === years + 2) {
        expPts = 9;
        reasons.push(`Stretch: asks ${expRequired} yrs`);
      } else {
        expPts = 0;
        reasons.push(`Asks ${expRequired} yrs (you have ${years})`);
      }
    } else {
      const hit = SENIORITY.find((s) => s.rx.test(title));
      expPts = hit ? hit.pts : 17;
      if (hit) reasons.push(hit.why);
    }

    // --- freshness ---
    const fresh = freshness(job.postedAt, job.firstSeenAt);
    if (fresh.why) reasons.push(fresh.why);

    // --- bonus & penalties ---
    let bonus = 0;
    if (job.market === 'india_office' && cityRxs.some((rx) => rx.test(job.location || ''))) {
      bonus = BONUS_MAX;
      reasons.push('In a preferred city');
    }
    let penalty = 0;
    const avoided = [];
    for (const { k, rx } of avoidRxs) {
      if (rx.test(title)) {
        penalty += AVOID_IN_TITLE;
        avoided.push(k);
      } else if (rx.test(body)) {
        penalty += AVOID_IN_BODY;
        avoided.push(k);
      }
    }
    penalty = Math.min(penalty, PENALTY_MAX);
    if (avoided.length) reasons.push(`Mentions ${avoided.join(', ')}`);

    if (missing.length && matched.length) reasons.push(`Also asks for ${missing.slice(0, 3).map((m) => m.label).join(', ')}`);
    if (titleOnly) reasons.push('Scored on the title only (no description)');
    if (matched.length) reasons.unshift(`Matches ${matched.slice(0, 5).join(', ')}${matched.length > 5 ? ` +${matched.length - 5}` : ''}`);

    const total = Math.max(0, Math.min(100, Math.round(skillScore + role + expPts + fresh.pts + bonus - penalty)));
    return {
      score: total,
      // The parsed experience range ({ min, max } in years, or null), stored for the experience filter.
      exp,
      details: {
        matched,
        missingCore,
        // Technologies the job names that aren't in your skills, and the share of its stack you cover (0–100).
        missingStack: missing.slice(0, 8).map((m) => m.label),
        coverage: Math.round(coverage * 100),
        titleOnly,
        expRequired,
        reasons,
        breakdown: { skills: skillScore, role, experience: expPts, freshness: fresh.pts, bonus, penalty },
      },
    };
  };
}

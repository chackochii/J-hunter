/**
 * Match score (0–100) of a job against the profile.
 *
 *   Skills       50  core skills count 3 (×1.3 when in the title), other skills count 1
 *   Role/title   20  preferred title + a core skill in the title
 *   Experience   20  "X–Y years" parsed from the description, else seniority words in the title
 *   Freshness    10  how recently it was posted
 *   Bonus        +5  office job in a preferred city
 *   Penalty      −5  "avoid" keywords: −5 in the title, −2 in the description only (−5 at most in total)
 */

const BONUS_MAX = 5;
const PENALTY_MAX = 5;
const AVOID_IN_TITLE = 5;
const AVOID_IN_BODY = 2;

// Known spellings for common skills. Anything not listed is matched literally.
const ALIASES = {
  react: { strong: ['react', 'react.js', 'reactjs', 'react js'] },
  'node.js': { strong: ['node.js', 'nodejs', 'node js', 'node'] },
  node: { strong: ['node.js', 'nodejs', 'node js', 'node'] },
  express: { strong: ['express.js', 'expressjs', 'express js'], weak: ['express'], weakIf: 'node' },
  'express.js': { strong: ['express.js', 'expressjs', 'express js'], weak: ['express'], weakIf: 'node' },
  mongodb: { strong: ['mongodb', 'mongo db', 'mongoose', 'mongo'] },
  javascript: { strong: ['javascript', 'es6', 'ecmascript', 'js'] },
  typescript: { strong: ['typescript'] },
  python: { strong: ['python', 'python3'] },
  fastapi: { strong: ['fastapi', 'fast api'] },
  django: { strong: ['django'] },
  flask: { strong: ['flask'] },
  redux: { strong: ['redux', 'redux toolkit', 'rtk'] },
  'next.js': { strong: ['next.js', 'nextjs', 'next js'] },
  'rest api': { strong: ['rest api', 'rest apis', 'restful', 'rest-ful', 'rest services', 'rest endpoints'] },
  postgresql: { strong: ['postgresql', 'postgres', 'psql'] },
  sql: { strong: ['sql', 'mysql', 'postgresql', 'postgres'] },
  docker: { strong: ['docker', 'containers', 'containerization'] },
  kubernetes: { strong: ['kubernetes', 'k8s'] },
  aws: { strong: ['aws', 'amazon web services', 'lambda', 'ec2', 's3'] },
  git: { strong: ['git', 'github', 'gitlab'] },
  'html/css': { strong: ['html', 'html5', 'css', 'css3', 'scss', 'sass'] },
  tailwind: { strong: ['tailwind', 'tailwindcss', 'tailwind css'] },
  redis: { strong: ['redis'] },
  graphql: { strong: ['graphql'] },
  microservices: { strong: ['microservices', 'micro-services', 'microservice'] },
  mern: { strong: ['mern'] },
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRx = (phrase) =>
  new RegExp(`(?<![a-z0-9+#])${esc(String(phrase).trim().toLowerCase()).replace(/\s+/g, '[\\s-]?')}(?![a-z0-9+#])`, 'i');
const canon = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

function compileSkill(skill) {
  const key = canon(skill.name);
  const def = ALIASES[key] || { strong: [key] };
  return {
    name: skill.name,
    core: Boolean(skill.core),
    key,
    strong: def.strong.map(wordRx),
    weak: (def.weak || []).map(wordRx),
    weakIf: def.weakIf || null,
  };
}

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
  const titleRxs = (profile.preferredTitles || []).filter(Boolean).map(wordRx);
  const avoidRxs = (profile.avoidKeywords || []).filter(Boolean).map((k) => ({ k, rx: wordRx(k) }));
  const cityRxs = (profile.preferredCities || []).filter(Boolean).map(wordRx);
  const genericDevRx = /(?<![a-z])(engineer|developer|programmer|sde|swe)(?![a-z])/i;

  return function score(job) {
    const title = job.title || '';
    const body = `${(job.tags || []).join(' ')}\n${job.descriptionText || job.excerpt || ''}`;

    // --- skills ---
    const matchedKeys = new Set();
    const matched = [];
    let skillPts = 0;
    let coreInTitle = false;
    const tryMatch = (s, rxs) => {
      const inTitle = rxs.some((rx) => rx.test(title));
      const inBody = inTitle || rxs.some((rx) => rx.test(body));
      if (!inBody) return false;
      matchedKeys.add(s.key);
      matched.push(s.name);
      skillPts += s.core ? 3 * (inTitle ? 1.3 : 1) : 1;
      if (s.core && inTitle) coreInTitle = true;
      return true;
    };
    for (const s of skills) tryMatch(s, s.strong);
    for (const s of skills) {
      if (!matchedKeys.has(s.key) && s.weak.length && [...matchedKeys].some((k) => k.startsWith(s.weakIf))) {
        tryMatch(s, s.weak);
      }
    }
    const skillScore = Math.min(50, Math.round((skillPts / 12) * 50));
    const missingCore = skills.filter((s) => s.core && !matchedKeys.has(s.key)).map((s) => s.name);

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

    if (matched.length) reasons.unshift(`Matches ${matched.slice(0, 5).join(', ')}${matched.length > 5 ? ` +${matched.length - 5}` : ''}`);

    const total = Math.max(0, Math.min(100, Math.round(skillScore + role + expPts + fresh.pts + bonus - penalty)));
    return {
      score: total,
      // The parsed experience range ({ min, max } in years, or null), stored for the experience filter.
      exp,
      details: {
        matched,
        missingCore,
        expRequired,
        reasons,
        breakdown: { skills: skillScore, role, experience: expPts, freshness: fresh.pts, bonus, penalty },
      },
    };
  };
}

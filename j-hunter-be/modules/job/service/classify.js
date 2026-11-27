/**
 * Decides which of the three J-Hunter buckets a job belongs to:
 *
 *   remote_india   Remote roles based in India or explicitly open to candidates in India
 *   remote_global  Remote roles outside India (international companies / boards)
 *   india_office   On-site or hybrid roles in an Indian city ("work from office")
 *
 * Anything else (e.g. on-site in Berlin) is dropped.
 */

const INDIA_PLACES = [
  'india', 'indian', 'bharat', 'bengaluru', 'bangalore', 'mumbai', 'bombay', 'navi mumbai', 'thane',
  'pune', 'hyderabad', 'secunderabad', 'chennai', 'madras', 'gurugram', 'gurgaon', 'noida',
  'greater noida', 'new delhi', 'delhi', 'delhi ncr', 'ncr', 'kolkata', 'calcutta', 'ahmedabad',
  'gandhinagar', 'jaipur', 'kochi', 'cochin', 'kerala', 'coimbatore', 'indore', 'chandigarh', 'mohali',
  'trivandrum', 'thiruvananthapuram', 'mysore', 'mysuru', 'visakhapatnam', 'vizag', 'nagpur', 'lucknow',
  'bhubaneswar', 'surat', 'vadodara', 'goa', 'mangalore', 'mangaluru', 'karnataka', 'maharashtra',
  'telangana', 'tamil nadu', 'haryana', 'uttar pradesh', 'gujarat', 'west bengal', 'rajasthan',
  'madhya pradesh', 'andhra pradesh', 'odisha',
];
const INDIA_RX = new RegExp(`(?<![a-z])(${INDIA_PLACES.join('|')})(?![a-z])`, 'i');

const CITY_RX = new RegExp(
  `(?<![a-z])(${INDIA_PLACES.filter((p) => !/india|indian|bharat|kerala|karnataka|maharashtra|telangana|tamil|haryana|pradesh|gujarat|bengal|rajasthan|odisha|ncr/.test(p)).join('|')})(?![a-z])`,
  'i',
);

const REMOTE_RX = /(?<![a-z])(remote|work from home|work-from-home|wfh|anywhere|distributed|telecommute)(?![a-z])/i;
const HYBRID_RX = /(?<![a-z])hybrid(?![a-z])/i;

// Signals that a remote job is open to someone living in India.
const OPEN_TO_INDIA_RX =
  /(?<![a-z])(worldwide|anywhere|global|globally|international|apac|asia|asia[- ]pacific|any location|all countries|everywhere|south asia|ist)(?![a-z])/i;
const NOT_INDIA_ASIA_RX = /(south[\s-]?east|east|central)\s+asia(n)?/gi;

// Places / regions / time zones that mean "restricted to somewhere other than India".
const ELSEWHERE = [
  // regions
  'us', 'usa', 'u\\.s\\.a?\\.?', 'usca', 'united states', 'america', 'americas', 'north america', 'south america',
  'central america', 'latin america', 'latam', 'caribbean', 'europe', 'european', 'eu', 'eea', 'emea', 'dach',
  'benelux', 'nordics?', 'scandinavia', 'baltics', 'cee', 'middle east', 'mena', 'gcc', 'africa', 'oceania', 'anz',
  'southeast asia', 'south east asia', 'east asia',
  // countries
  'canada', 'mexico', 'brazil', 'argentina', 'chile', 'colombia', 'peru', 'uruguay', 'costa rica', 'uk', 'u\\.k\\.',
  'united kingdom', 'britain', 'great britain', 'england', 'scotland', 'wales', 'ireland', 'germany', 'deutschland',
  'france', 'spain', 'portugal', 'italy', 'netherlands', 'belgium', 'luxembourg', 'switzerland', 'austria', 'poland',
  'czechia', 'czech republic', 'slovakia', 'hungary', 'romania', 'bulgaria', 'greece', 'croatia', 'serbia', 'slovenia',
  'bosnia', 'montenegro', 'albania', 'north macedonia', 'moldova', 'ukraine', 'belarus', 'russia', 'lithuania',
  'latvia', 'estonia', 'finland', 'sweden', 'norway', 'denmark', 'iceland', 'cyprus', 'malta', 'turkey', 'türkiye',
  'israel', 'lebanon', 'jordan', 'egypt', 'morocco', 'tunisia', 'nigeria', 'kenya', 'ghana', 'south africa', 'uae',
  'united arab emirates', 'dubai', 'abu dhabi', 'saudi arabia', 'ksa', 'qatar', 'bahrain', 'kuwait', 'oman',
  'pakistan', 'bangladesh', 'sri lanka', 'nepal', 'australia', 'new zealand', 'japan', 'south korea', 'korea',
  'china', 'hong kong', 'taiwan', 'singapore', 'malaysia', 'indonesia', 'philippines', 'vietnam', 'thailand',
  // US states, DC, Canadian provinces
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland',
  'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada',
  'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma',
  'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah', 'vermont',
  'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'd\\.c\\.', 'ontario', 'quebec',
  'british columbia', 'alberta',
  // big non-Indian tech cities
  'london', 'berlin', 'munich', 'paris', 'amsterdam', 'dublin', 'madrid', 'barcelona', 'lisbon', 'warsaw', 'krakow',
  'prague', 'vienna', 'zurich', 'stockholm', 'copenhagen', 'oslo', 'helsinki', 'nyc', 'san francisco', 'bay area',
  'seattle', 'austin', 'boston', 'chicago', 'los angeles', 'denver', 'atlanta', 'miami', 'toronto', 'vancouver',
  'montreal', 'sydney', 'melbourne', 'tokyo', 'seoul', 'tel aviv', 'sao paulo', 'são paulo', 'mexico city',
  'buenos aires',
  // time zones
  'cet', 'cest', 'est', 'edt', 'pst', 'pdt', 'cst', 'mst', 'gmt', 'bst', 'aest', 'us time ?zones?',
];
const RESTRICTED_RX = new RegExp(`(?<![a-z])(${ELSEWHERE.join('|')})(?![a-z])`, 'i');
// "Austin, TX" / "Toronto, ON" style (case-sensitive on purpose)
const STATE_CODE_RX = /,\s*[A-Z]{2}(?![A-Za-z])/;

// Roles we keep at all (J-Hunter is for software developers).
const TECH_RX =
  /(?<![a-z])(engineer|engineering|developer|programmer|sde|swe|sdet|software|full[\s-]?stack|back[\s-]?end|front[\s-]?end|web|devops|sre|mern|mean|node(\.?js)?|react(\.?js)?|python|django|fastapi|flask|javascript|typescript|java|golang|api|cloud|platform|architect|tech(nical)? lead|qa|automation|data engineer|ml|ai|mobile|android|ios|flutter)(?![a-z])/i;
const NON_TECH_RX =
  /(?<![a-z])(sales|account executive|account manager|recruiter|recruiting|talent acquisition|marketing|accountant|legal|counsel|paralegal|customer success|designer|copywriter|nurse|teacher|tutor)(?![a-z])/i;

export const isIndiaText = (text = '') => INDIA_RX.test(text);
export const isTechRole = (title = '') => TECH_RX.test(title) && !NON_TECH_RX.test(title);

/** Normalised Indian city for de-duplication of office jobs (e.g. "bangalore" → "bengaluru"). */
export function indianCity(text = '') {
  const m = CITY_RX.exec(text);
  if (!m) return '';
  const c = m[1].toLowerCase();
  const alias = { bangalore: 'bengaluru', bombay: 'mumbai', gurgaon: 'gurugram', calcutta: 'kolkata', madras: 'chennai', cochin: 'kochi', mysore: 'mysuru', vizag: 'visakhapatnam', mangalore: 'mangaluru', 'new delhi': 'delhi' };
  return alias[c] || c;
}

/** true / false / null (unclear) — can a person living in India take this remote job? */
export function indiaEligibility(text = '') {
  const t = text.trim();
  if (!t || /^remote\.?$/i.test(t)) return null;
  if (isIndiaText(t) || OPEN_TO_INDIA_RX.test(t.replace(NOT_INDIA_ASIA_RX, ' '))) return true;
  if (RESTRICTED_RX.test(t) || STATE_CODE_RX.test(t)) return false;
  return null;
}

/**
 * @param {object} raw  Normalised job from a source connector. Useful fields:
 *   title, location, eligibilityText, country, remote (bool|null), workMode, indiaEligible (bool|null)
 * @returns {{market, workMode, indiaEligible} | null}
 */
export function classify(raw) {
  const where = [raw.location, raw.eligibilityText, raw.country].filter(Boolean).join(' | ');
  const title = raw.title || '';

  let workMode = raw.workMode || null;
  if (!workMode) {
    if (raw.remote === true) workMode = 'remote';
    else if (HYBRID_RX.test(where) || HYBRID_RX.test(title)) workMode = 'hybrid';
    else if (raw.remote !== false && (REMOTE_RX.test(where) || REMOTE_RX.test(title))) workMode = 'remote';
    else workMode = 'onsite';
  }

  const inIndia = isIndiaText(where) || /^(in|ind|india)$/i.test(String(raw.country || '').trim());

  if (workMode === 'remote') {
    if (inIndia) return { market: 'remote_india', workMode, indiaEligible: true };
    const hint = raw.indiaEligible ?? null;
    const fromText = indiaEligibility([raw.eligibilityText, raw.location].filter(Boolean).join(' | '));
    return { market: 'remote_global', workMode, indiaEligible: hint ?? fromText };
  }

  if (inIndia) return { market: 'india_office', workMode, indiaEligible: true };
  return null;
}

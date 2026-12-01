// Resume upload: read a PDF, DOCX or text resume and suggest profile values from it (skills, years of
// experience, name). Nothing is saved here and the file is not kept: the Profile page shows the
// suggestions and you choose what to take.
import { httpError } from '../../../utils/httpError.js';
import { catalogId, CATALOG, findSkills } from '../../job/service/skills.js';

const MAX_TEXT = 200_000;

/** The file's text. PDF and DOCX are recognised by their first bytes, not by the file name. */
export async function extractText(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw httpError(400, 'No file received');
  const head = buffer.subarray(0, 8).toString('latin1');

  if (head.startsWith('%PDF')) {
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const { text } = await parser.getText();
      return String(text || '').slice(0, MAX_TEXT);
    } catch (err) {
      throw httpError(400, `Couldn't read this PDF (${err.message}). If it is a scan, export a text PDF or DOCX instead.`);
    } finally {
      await parser.destroy().catch(() => {});
    }
  }
  if (head.startsWith('PK')) {
    const { default: mammoth } = await import('mammoth');
    try {
      const { value } = await mammoth.extractRawText({ buffer });
      return String(value || '').slice(0, MAX_TEXT);
    } catch (err) {
      throw httpError(400, `Couldn't read this DOCX (${err.message}).`);
    }
  }
  if (head.startsWith('\xD0\xCF\x11\xE0')) throw httpError(400, 'Old .doc files are not supported. Save the resume as PDF or DOCX.');
  // Plain text: refuse anything with control bytes (some other binary format).
  const sample = buffer.subarray(0, 4000);
  if (sample.some((b) => b < 9)) throw httpError(400, 'Unsupported file. Upload a PDF, DOCX or text resume.');
  return buffer.toString('utf8').slice(0, MAX_TEXT);
}

// --- years of experience ---------------------------------------------------------------------------

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const MON = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
// "Jan 2021", "January, 2021", "03/2021", "2021"
const DATE = `(?:(${MON})\\s*[,']?\\s*((?:19|20)\\d{2})|(\\d{1,2})\\s*[/.]\\s*((?:19|20)\\d{2})|((?:19|20)\\d{2}))`;
const NOW = '(present|current|currently|now|today|till\\s+date|to\\s+date|ongoing)';
const RANGE_RX = new RegExp(`${DATE}\\s*(?:-|–|—|to|till|until)\\s*(?:${DATE}|${NOW})`, 'gi');

const toMonthIndex = (monthName, year, monthNum, year2, yearOnly) => {
  if (monthName) return Number(year) * 12 + MONTHS[monthName.slice(0, 3).toLowerCase()];
  if (monthNum) return Number(year2) * 12 + Math.min(Math.max(Number(monthNum), 1), 12) - 1;
  return Number(yearOnly) * 12; // a bare year counts from January
};

const HEADING_MAX_WORDS = 5;
const WORK_HEADING = /^(?:work|professional|employment|career|relevant|industry)?\s*(?:experience|experiences|history|employment|work history)\b/i;
const OTHER_HEADING =
  /^(?:education|academic|academics|qualifications?|projects?|personal projects|skills|technical skills|certifications?|courses|achievements|awards|languages|interests|hobbies|declaration|references|publications|summary|profile|objective)\b/i;

const isHeading = (line, rx) => {
  const t = line.trim().replace(/[:\-–—_|•]+$/, '').trim();
  return t.length > 0 && t.split(/\s+/).length <= HEADING_MAX_WORDS && rx.test(t);
};

/** The lines under "Experience" / "Work history" headings; the whole text minus "Education" when there is none. */
function workSection(text) {
  const lines = text.split(/\r?\n/);
  const work = [];
  const rest = [];
  let section = 'none';
  let sawWork = false;
  for (const line of lines) {
    if (isHeading(line, WORK_HEADING)) {
      section = 'work';
      sawWork = true;
      continue;
    }
    if (isHeading(line, OTHER_HEADING)) {
      section = /^(education|academic|qualification)/i.test(line.trim()) ? 'education' : 'other';
      continue;
    }
    if (section === 'work') work.push(line);
    if (section !== 'education') rest.push(line);
  }
  return (sawWork ? work : rest).join('\n');
}

/**
 * Date ranges in the work section ("Jan 2021 – Present", "2019 - 2022"), with overlaps merged.
 * Returns { months, ranges: [{ from, to }] } where from/to are "YYYY-MM".
 */
export function experienceFromDates(text, now = new Date()) {
  const nowIndex = now.getFullYear() * 12 + now.getMonth();
  const spans = [];
  for (const m of workSection(text).matchAll(RANGE_RX)) {
    const start = toMonthIndex(m[1], m[2], m[3], m[4], m[5]);
    const end = m[11] ? nowIndex : toMonthIndex(m[6], m[7], m[8], m[9], m[10]);
    if (start < 1980 * 12 || start > nowIndex || end < start) continue;
    spans.push([start, Math.min(end, nowIndex)]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const s of spans) {
    const last = merged.at(-1);
    if (last && s[0] <= last[1] + 1) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  const ym = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
  // A range ending in the same month it started still counts that month.
  const months = merged.reduce((sum, [a, b]) => sum + (b - a) + 1, 0);
  return { months, ranges: merged.map(([a, b]) => ({ from: ym(a), to: ym(b) })) };
}

const STATED_RX = /(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:[\w/.&+-]+\s+){0,4}?(?:experience|exp\b)/gi;

/** "3.5 years of experience" as written in the resume: the largest figure, or null. */
export function statedExperience(text) {
  let best = null;
  for (const m of text.matchAll(STATED_RX)) {
    const n = Number(m[1]);
    if (n > 0 && n <= 40 && (best === null || n > best)) best = n;
  }
  return best;
}

// --- name ------------------------------------------------------------------------------------------

/** The first line that looks like a person's name (2–4 words, letters only), within the first few lines. */
export function guessName(text) {
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 6)) {
    if (line.length > 50 || /[\d@:/|]/.test(line)) continue;
    if (/\b(resume|curriculum|vitae|cv|profile|developer|engineer)\b/i.test(line)) continue;
    const words = line.split(/\s+/);
    if (words.length >= 2 && words.length <= 4 && words.every((w) => /^[\p{L}][\p{L}.'-]*$/u.test(w))) {
      // "JOHN DOE" → "John Doe"
      return line === line.toUpperCase() ? words.map((w) => w[0] + w.slice(1).toLowerCase()).join(' ') : line;
    }
  }
  return null;
}

// --- analysis --------------------------------------------------------------------------------------

/**
 * Suggestions for the profile from resume text.
 *   skills: [{ name, mentions, inProfile, suggestCore }]  catalogue skills found, most mentioned first
 *   years:  { suggested, stated, fromDates, ranges }      suggested = stated, else from the date ranges
 */
export function analyzeResume(text, profile = {}, now = new Date()) {
  const clean = String(text || '').replace(/ /g, ' ');
  const mine = new Set((profile.skills || []).map((s) => catalogId(s.name) || String(s.name).trim().toLowerCase()));

  const skills = findSkills(clean).map((s) => ({
    name: s.label,
    mentions: s.count,
    inProfile: mine.has(s.id),
    // A language or framework you mention three times or more is probably part of your main stack.
    suggestCore: CATALOG[s.id].stack === 1 && s.count >= 3,
  }));

  const stated = statedExperience(clean);
  const dates = experienceFromDates(clean, now);
  const fromDates = dates.months ? Math.round((dates.months / 12) * 10) / 10 : null;
  const best = stated ?? fromDates;

  return {
    chars: clean.length,
    name: guessName(clean),
    years: { suggested: best === null ? null : Math.round(best), stated, fromDates, ranges: dates.ranges },
    skills,
  };
}

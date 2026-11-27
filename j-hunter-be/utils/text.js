import sanitizeHtml from 'sanitize-html';
import { decode as decodeEntities } from 'he';

const ALLOWED_TAGS = [
  'p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'a', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'code', 'pre', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'span',
];

/** Sanitised HTML that is safe to render in the client (no scripts, styles or event handlers). */
export function safeHtml(html = '') {
  if (!html) return '';
  let input = String(html);
  // Some APIs (Greenhouse) return entity-escaped HTML: "&lt;p&gt;..."
  if (/&lt;\/?[a-z][\s\S]*?&gt;/i.test(input) && !/<[a-z][^>]*>/i.test(input)) input = decodeEntities(input);
  return sanitizeHtml(input, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      h1: 'h3',
      h2: 'h3',
      a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
    },
  }).trim();
}

/** Plain text for search, scoring and excerpts. Fast and good enough for job descriptions. */
export function htmlToText(html = '') {
  if (!html) return '';
  let s = String(html);
  if (/&lt;\/?[a-z]/i.test(s) && !/<[a-z][^>]*>/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|tr|ul|ol|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(s)
    .replace(/[ \t\u00a0\u200b]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Single-line clean-up for titles, company names, locations. */
export function cleanLine(value, max = 500) {
  if (value === undefined || value === null) return '';
  return htmlToText(String(value)).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function makeExcerpt(text = '', max = 280) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40))}…`;
}

/** Parse many date shapes: ISO strings, ISO without zone (treated as UTC), epoch seconds/ms. */
export function toDate(value) {
  if (value === undefined || value === null || value === '') return null;
  let d;
  if (typeof value === 'number' || /^\d+$/.test(String(value))) {
    const n = Number(value);
    d = new Date(n < 1e12 ? n * 1000 : n);
  } else {
    const s = String(value).trim();
    d = new Date(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s) ? `${s}Z` : s);
  }
  if (Number.isNaN(d.getTime())) return null;
  // Guard against nonsense dates from feeds.
  if (d.getTime() > Date.now() + 2 * 86_400_000 || d.getFullYear() < 2000) return null;
  return d;
}

export const num = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export const uniq = (arr) => [...new Set((arr || []).filter(Boolean))];

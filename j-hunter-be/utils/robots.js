// robots.txt for the unofficial job-site sources (connectors/indiaBoards.js): before reading a page,
// check that the site allows it, and honour any Crawl-delay. Rules follow RFC 9309: the group for our
// user agent (else "*"), longest matching Allow/Disallow wins, "*" and "$" wildcards.
import { request } from './http.js';

const TTL_MS = 12 * 3_600_000;
const cache = new Map(); // origin → { at, rules, delaySec } | { at, blocked: message }

const OUR_TOKEN = 'j-hunter';

/** robots.txt text → { rules: [{ allow, path }], delaySec } for our user agent. */
export function parseRobots(text = '') {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [], delaySec: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === 'allow' || field === 'disallow') {
      if (value) current.rules.push({ allow: field === 'allow', path: value });
    } else if (field === 'crawl-delay') {
      const n = Number.parseFloat(value);
      if (Number.isFinite(n) && n >= 0) current.delaySec = n;
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && OUR_TOKEN.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  return {
    rules: chosen.flatMap((g) => g.rules),
    delaySec: chosen.reduce((max, g) => (g.delaySec !== null && g.delaySec > max ? g.delaySec : max), 0),
  };
}

const toRx = (pattern) =>
  new RegExp(`^${pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$')}`);

/** Is `pathAndQuery` ("/jobs/x?y=1") allowed by these rules? */
export function isAllowed(rules, pathAndQuery) {
  let best = null;
  for (const r of rules) {
    if (!toRx(r.path).test(pathAndQuery)) continue;
    const len = r.path.replace(/[*$]/g, '').length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
  }
  return best ? best.allow : true;
}

async function load(origin) {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < TTL_MS) return hit;
  let entry;
  try {
    const text = await request(`${origin}/robots.txt`, { as: 'text', headers: { Accept: 'text/plain' }, retries: 0, timeout: 15_000 });
    entry = { at: Date.now(), ...parseRobots(text) };
  } catch (err) {
    // No robots.txt: everything is allowed. Refused or broken: read nothing until it answers.
    entry = err.status === 404 || err.status === 410
      ? { at: Date.now(), rules: [], delaySec: 0 }
      : { at: Date.now(), blocked: `robots.txt couldn't be read (${err.status ? `HTTP ${err.status}` : err.message}), so nothing is read from this site` };
  }
  cache.set(origin, entry);
  return entry;
}

/**
 * Throws when robots.txt doesn't allow `url` for J-Hunter. Returns the site's Crawl-delay in ms
 * (0 when none), which the caller waits between requests.
 */
export async function assertRobotsAllow(url) {
  const u = new URL(url);
  const entry = await load(u.origin);
  if (entry.blocked) throw new Error(entry.blocked);
  if (!isAllowed(entry.rules, `${u.pathname}${u.search}`)) {
    throw new Error(`${u.hostname}'s robots.txt doesn't allow ${u.pathname}, so J-Hunter doesn't read it`);
  }
  return Math.round(entry.delaySec * 1000);
}

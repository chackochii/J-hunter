// The single-row profile (id = 1): skills, titles, keywords and alert settings
// that drive match scoring, keyword search and the "new since last visit" counters.
import db from '../../../models/index.js';
import { DEFAULT_PROFILE } from '../../../config/defaultProfile.js';

const { Profile } = db;

export async function getProfile() {
  const [profile] = await Profile.findOrCreate({ where: { id: 1 }, defaults: DEFAULT_PROFILE });
  return profile;
}

const strList = (v, max = 60) =>
  Array.isArray(v)
    ? [...new Set(v.map((x) => String(x ?? '').trim()).filter(Boolean))].slice(0, max).map((s) => s.slice(0, 80))
    : undefined;

/** Validate and pick allowed profile fields from a request body. */
export function sanitizeProfileInput(body = {}) {
  const out = {};
  if (body.name !== undefined) out.name = String(body.name).slice(0, 120);
  if (body.yearsExperience !== undefined) {
    const y = Number.parseInt(body.yearsExperience, 10);
    if (Number.isFinite(y) && y >= 0 && y <= 40) out.yearsExperience = y;
  }
  if (Array.isArray(body.skills)) {
    const seen = new Set();
    out.skills = body.skills
      .map((s) => ({ name: String(s?.name ?? '').trim().slice(0, 60), core: Boolean(s?.core) }))
      .filter((s) => s.name && !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()))
      .slice(0, 80);
  }
  for (const k of ['preferredTitles', 'searchKeywords', 'avoidKeywords', 'preferredCities', 'blockedCompanies', 'hiddenTitleWords']) {
    const v = strList(body[k], k === 'searchKeywords' ? 10 : 60);
    if (v) out[k] = v;
  }
  if (body.alertMinScore !== undefined) {
    const s = Number.parseInt(body.alertMinScore, 10);
    if (Number.isFinite(s) && s >= 0 && s <= 100) out.alertMinScore = s;
  }
  return out;
}

/** Saves the allowed fields. Re-scoring the jobs is the caller's job (see profileController). */
export async function updateProfile(body) {
  const profile = await getProfile();
  await profile.update(sanitizeProfileInput(body));
  return profile;
}

/** Marks everything as seen: clears "New" badges and the alert counter. */
export async function markProfileSeen() {
  const profile = await getProfile();
  await profile.update({ lastVisitAt: new Date() });
  return profile.lastVisitAt;
}

// The Sources page: every connector with its terms, interval, key status,
// last run and how many visible jobs it currently contributes.
import db from '../../../models/index.js';
import { config } from '../../../config/env.js';
import { SOURCES, PLANNED_SOURCES } from '../connectors/index.js';
import { scraperStatus } from '../connectors/scraper.js';

const { sequelize, SourceState } = db;

export async function listSources() {
  const [states, counts, scraper] = await Promise.all([
    SourceState.findAll({ raw: true }),
    sequelize.query(
      `SELECT s->>'key' AS key, COUNT(DISTINCT j.id)::int AS count
         FROM jobs j, jsonb_array_elements(j.sources) s
        WHERE j.hidden = false
        GROUP BY 1`,
      { type: 'SELECT' },
    ),
    scraperStatus(),
  ]);
  const stateBy = Object.fromEntries(states.map((s) => [s.key, s]));
  const countBy = Object.fromEntries(counts.map((c) => [c.key, c.count]));

  return {
    active: SOURCES.map((s) => ({
      key: s.key,
      name: s.name,
      website: s.website,
      endpoint: s.endpoint,
      docs: s.docs,
      type: s.type,
      markets: s.markets,
      requiresKey: s.requiresKey,
      envKeys: s.envKeys,
      signup: s.signup || null,
      unofficial: Boolean(s.unofficial),
      setupHint: s.setupHint || null,
      enabled: s.isEnabled(),
      terms: s.terms,
      minIntervalMinutes: s.minIntervalMinutes,
      usesKeywords: s.usesKeywords,
      companies: s.companies || null,
      state: stateBy[s.key] || null,
      jobCount: countBy[s.key] || 0,
    })),
    planned: PLANNED_SOURCES,
    schedule: { cron: config.refresh.cron, timezone: config.refresh.timezone },
    // LinkedIn / Naukri / Indeed / Glassdoor crawler service: running? any site paused?
    scraper,
  };
}

/**
 * One-off refresh from the command line, without starting the web server.
 *   npm run refresh                      # all sources (respects per-source intervals)
 *   npm run refresh -- --force           # ignore intervals
 *   npm run refresh -- remotive himalayas
 */
import { connectDB, sequelize } from '../config/db.js';
import { refreshAndWait } from '../modules/refresh/service/aggregatorService.js';

const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

try {
  await connectDB();
} catch (err) {
  console.error(`Could not connect to PostgreSQL: ${err.message}`);
  console.error('Check DB_* or DATABASE_URL in j-hunter-be/.env (see .env.example).');
  process.exit(1);
}

const run = await refreshAndWait({ trigger: 'cli', force, only: only.length ? only : null });
console.table(
  Object.entries(run.perSource).map(([source, s]) => ({
    source,
    status: s.status,
    fetched: s.fetched ?? '',
    kept: s.kept ?? '',
    new: s.new ?? '',
    seconds: s.ms ? (s.ms / 1000).toFixed(1) : '',
    note: s.error || s.reason || (s.warnings ? `${s.warnings.length} warning(s)` : ''),
  })),
);
console.log('totals:', run.totals);
await sequelize.close();

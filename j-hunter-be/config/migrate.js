/**
 * Versioned schema changes (j-hunter-be/migrations/NNN-name.js).
 *
 * Each migration runs once, in file-name order, inside a transaction, and is recorded in the
 * `schema_migrations` table. They run at start-up BEFORE `sequelize.sync()`:
 *   - on an existing database, migrations change the tables that are already there;
 *   - on a new database the tables don't exist yet, so migrations skip them (`ifTable`) and
 *     `sync()` then creates every table from the models, already in the latest shape.
 * So a migration only ever touches a table through `ifTable`, and uses `IF NOT EXISTS` where it can.
 *
 * A migration module exports:
 *   up({ sequelize, transaction, ifTable })   required
 *   rescore = true                            optional: re-score all jobs once after start-up
 *                                             (fills derived columns such as exp_min)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

/** Runs the pending migrations. Returns [{ name, rescore }] for the ones that ran. */
export async function runMigrations(sequelize) {
  await sequelize.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       name VARCHAR(255) PRIMARY KEY,
       run_at TIMESTAMPTZ NOT NULL DEFAULT now()
     )`,
  );
  const [rows] = await sequelize.query('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  const files = (await fs.readdir(DIR)).filter((f) => /^\d{3}-[\w-]+\.js$/.test(f)).sort();

  const ran = [];
  for (const name of files) {
    if (done.has(name)) continue;
    const mod = await import(pathToFileURL(path.join(DIR, name)).href);
    if (typeof mod.up !== 'function') throw new Error(`Migration ${name} has no up() function`);
    await sequelize.transaction(async (transaction) => {
      const ifTable = async (table, ...statements) => {
        const [[{ exists }]] = await sequelize.query('SELECT to_regclass(:table) IS NOT NULL AS exists', {
          replacements: { table: `public.${table}` },
          transaction,
        });
        if (!exists) return false;
        for (const sql of statements) await sequelize.query(sql, { transaction });
        return true;
      };
      await mod.up({ sequelize, transaction, ifTable });
      await sequelize.query('INSERT INTO schema_migrations (name) VALUES (:name)', { replacements: { name }, transaction });
    });
    ran.push({ name, rescore: Boolean(mod.rescore) });
  }
  return ran;
}

import { Sequelize } from 'sequelize';
import pg from 'pg';
import { config } from './env.js';

const { db } = config;

const common = {
  dialect: 'postgres',
  logging: db.logging ? (sql) => console.log('[sql]', sql) : false,
  pool: { max: 10, min: 0, idle: 10_000 },
  dialectOptions: db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
  define: { underscored: true }, // snake_case columns in the database
};

export const sequelize = db.url
  ? new Sequelize(db.url, common)
  : new Sequelize(db.name, db.user, db.password, { ...common, host: db.host, port: db.port });

/**
 * When using discrete DB_* settings, create the database on first run if it is missing.
 * (With DATABASE_URL we assume the database already exists — e.g. Neon / Supabase / RDS.)
 */
async function ensureDatabaseExists() {
  if (db.url || !db.autoCreate) return;
  const base = { host: db.host, port: db.port, user: db.user, password: db.password };
  const probe = new pg.Client({ ...base, database: db.name });
  try {
    await probe.connect();
    await probe.end();
    return;
  } catch (err) {
    await probe.end().catch(() => {});
    if (err.code !== '3D000') throw err; // 3D000 = database does not exist
  }
  const admin = new pg.Client({ ...base, database: 'postgres' });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${db.name.replace(/"/g, '""')}"`);
    console.log(`[db] created database "${db.name}"`);
  } finally {
    await admin.end();
  }
}

/**
 * Connects, registers every model (models/index.js) and creates missing tables.
 * Throws on failure; server.js and scripts/refresh.js decide how to report it.
 */
export async function connectDB() {
  await ensureDatabaseExists();
  await sequelize.authenticate();
  await import('../models/index.js');
  // `sync()` creates missing tables. Schema changes later should go through migrations (see NEXT_PHASE.md).
  await sequelize.sync();
  const where = db.url ? 'DATABASE_URL' : `${db.host}:${db.port}/${db.name}`;
  console.log(`✅ PostgreSQL connected (${where})`);
}

export default connectDB;

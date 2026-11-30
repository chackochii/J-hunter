#!/usr/bin/env node
/**
 * npm run backup  →  j-hunter-be/backups/jhunter-YYYY-MM-DD-HHmm.json
 *
 * Saves what a refresh can't bring back: your profile (skills, keywords, hide lists…), your tracker
 * cards, and which jobs you hid and why. The jobs themselves aren't saved; the next refresh fetches
 * them again. Put the file back with `npm run restore -- <file>`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDB, sequelize } from '../config/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '../backups');

try {
  await connectDB();
  const { default: db } = await import('../models/index.js');
  const { Profile, Application, Job } = db;

  const profile = await Profile.findByPk(1, { raw: true });
  const applications = await Application.findAll({ raw: true, order: [['createdAt', 'ASC']] });
  // The fingerprint lets restore re-link a card to its job once the job is fetched again.
  const linked = await Job.findAll({
    where: { id: applications.map((a) => a.jobId).filter(Boolean) },
    attributes: ['id', 'fingerprint'],
    raw: true,
  });
  const fpById = Object.fromEntries(linked.map((j) => [j.id, j.fingerprint]));
  const hiddenJobs = await Job.findAll({
    where: { hidden: true },
    attributes: ['fingerprint', 'title', 'company', 'hiddenReason', 'hiddenAt'],
    raw: true,
  });

  const backup = {
    app: 'j-hunter',
    version: 1,
    createdAt: new Date().toISOString(),
    profile,
    applications: applications.map((a) => ({ ...a, jobFingerprint: fpById[a.jobId] || null })),
    // Jobs hidden by your hide lists come back by themselves (the lists are in the profile).
    hiddenJobs: hiddenJobs.filter((j) => j.hiddenReason !== 'rule'),
  };

  await fs.mkdir(dir, { recursive: true });
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
  const file = path.join(dir, `jhunter-${stamp}.json`);
  await fs.writeFile(file, JSON.stringify(backup, null, 2));
  console.log(
    `✅ Backup saved: ${file}\n   profile, ${backup.applications.length} tracker card(s), ${backup.hiddenJobs.length} hidden job(s)`,
  );
  await sequelize.close();
} catch (err) {
  console.error(`❌ Backup failed: ${err.message}`);
  await sequelize.close().catch(() => {});
  process.exit(1);
}

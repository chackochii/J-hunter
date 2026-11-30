#!/usr/bin/env node
/**
 * npm run restore -- backups/jhunter-2026-11-30-1405.json
 *
 * Puts back a backup made with `npm run backup`: replaces the profile, adds or updates the tracker
 * cards (matched by id), and hides the jobs you had hidden. Cards and hidden jobs are matched to jobs
 * by fingerprint, so after restoring into an empty database, run a refresh and then restore again to
 * re-link them. Nothing else is deleted.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { connectDB, sequelize } from '../config/db.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run restore -- <backup file>   (e.g. backups/jhunter-2026-11-30-1405.json)');
  process.exit(1);
}

try {
  const backup = JSON.parse(await fs.readFile(path.resolve(file), 'utf8'));
  if (backup.app !== 'j-hunter' || backup.version !== 1) throw new Error('Not a J-Hunter backup file (version 1)');

  await connectDB();
  const { default: db } = await import('../models/index.js');
  const { Profile, Application, Job } = db;
  const { applyHideRules, rescoreAll } = await import('../modules/job/service/jobService.js');

  // Profile
  const { createdAt, updatedAt, ...profileData } = backup.profile || {};
  await Profile.upsert({ ...profileData, id: 1 });
  const profile = await Profile.findByPk(1);

  // Tracker cards
  const fps = [...new Set([...backup.applications, ...backup.hiddenJobs].map((x) => x.jobFingerprint || x.fingerprint).filter(Boolean))];
  const jobs = fps.length ? await Job.findAll({ where: { fingerprint: fps }, attributes: ['id', 'fingerprint'], raw: true }) : [];
  const idByFp = Object.fromEntries(jobs.map((j) => [j.fingerprint, j.id]));
  let cards = 0;
  let linked = 0;
  for (const { jobFingerprint, createdAt: c, updatedAt: u, ...card } of backup.applications || []) {
    const jobId = (jobFingerprint && idByFp[jobFingerprint]) || null;
    const taken = jobId && (await Application.findOne({ where: { jobId }, attributes: ['id'], raw: true }));
    await Application.upsert({ ...card, jobId: taken && taken.id !== card.id ? null : jobId });
    cards += 1;
    if (jobId) linked += 1;
  }

  // Hidden jobs
  let hidden = 0;
  for (const h of backup.hiddenJobs || []) {
    const id = idByFp[h.fingerprint];
    if (!id) continue;
    await Job.update({ hidden: true, hiddenReason: h.hiddenReason || 'other', hiddenAt: h.hiddenAt || new Date() }, { where: { id } });
    hidden += 1;
  }

  await rescoreAll(profile); // also applies the restored hide lists
  const rules = await applyHideRules(profile);
  console.log(
    `✅ Restored from ${file}\n   profile, ${cards} tracker card(s) (${linked} linked to a job), ${hidden} of ${backup.hiddenJobs.length} hidden job(s)` +
      (rules.hidden ? `, ${rules.hidden} more hidden by your hide lists` : ''),
  );
  await sequelize.close();
} catch (err) {
  console.error(`❌ Restore failed: ${err.message}`);
  await sequelize.close().catch(() => {});
  process.exit(1);
}

// Application tracker cards: Saved → Applied → Interview → Offer / Rejected, and their reminders
// (follow up after applying, and next-step dates that are due).
import { Op } from 'sequelize';
import db from '../../../models/index.js';
import { config } from '../../../config/env.js';
import { httpError } from '../../../utils/httpError.js';
import { APPLICATION_STATUSES } from '../model/application.js';

const { Application, Job } = db;

const DAY = 86_400_000;
const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY);

/**
 * Record a status change: add it to the card's timeline, stamp appliedAt the first time, and set the
 * follow-up reminder (FOLLOW_UP_DAYS after applying; cleared when the card moves on).
 */
export function addTimeline(app, status) {
  const timeline = Array.isArray(app.timeline) ? [...app.timeline] : [];
  const changed = timeline.at(-1)?.status !== status;
  if (changed) timeline.push({ status, at: new Date().toISOString() });
  app.timeline = timeline;
  if (status === 'applied' && !app.appliedAt) app.appliedAt = new Date();
  if (changed) app.followUpAt = status === 'applied' ? addDays(app.appliedAt, config.reminders.followUpDays) : null;
}

/** Allowed, trimmed fields from a request body. */
const pick = (body = {}) => {
  const out = {};
  for (const k of ['title', 'company', 'location', 'url', 'source', 'notes']) {
    if (body[k] !== undefined) out[k] = body[k] === null ? null : String(body[k]).slice(0, k === 'notes' ? 20_000 : 1000);
  }
  for (const k of ['appliedAt', 'nextStepAt', 'followUpAt']) {
    if (body[k] !== undefined) {
      const d = body[k] ? new Date(body[k]) : null;
      out[k] = d && !Number.isNaN(d.getTime()) ? d : null;
    }
  }
  if (body.url && !/^https?:\/\//i.test(String(body.url))) out.url = null;
  return out;
};

const findOr404 = async (id) => {
  const app = await Application.findByPk(id);
  if (!app) throw httpError(404, 'Application not found');
  return app;
};

export const listApplications = () =>
  Application.findAll({
    order: [['updatedAt', 'DESC']],
    include: [{ model: Job, as: 'job', attributes: ['id', 'score', 'companyLogo', 'market', 'workMode'], required: false }],
  });

/** Manual entry — e.g. a job you found on LinkedIn or Naukri yourself. */
export async function createApplication(body = {}) {
  const data = pick(body);
  if (!data.title || !data.company) throw httpError(400, 'title and company are required');
  const status = APPLICATION_STATUSES.includes(body.status) ? body.status : 'saved';
  const app = Application.build({ ...data, status, source: data.source || 'Manual', timeline: [] });
  addTimeline(app, status);
  if (data.followUpAt) app.followUpAt = data.followUpAt; // an explicit date wins
  await app.save();
  return app;
}

export async function updateApplication(id, body = {}) {
  const app = await findOr404(id);
  const data = pick(body);
  app.set(data);
  if (body.status !== undefined) {
    if (!APPLICATION_STATUSES.includes(body.status)) throw httpError(400, 'Invalid status');
    if (body.status !== app.status) {
      app.status = body.status;
      addTimeline(app, app.status);
      if (data.followUpAt) app.followUpAt = data.followUpAt; // an explicit date wins
    }
  }
  await app.save();
  return app;
}

export async function deleteApplication(id) {
  const n = await Application.destroy({ where: { id } });
  if (!n) throw httpError(404, 'Application not found');
}

// ------------------------------------------------------------------------------------------------
// Reminders
// ------------------------------------------------------------------------------------------------

const startOfTomorrow = () => {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return d;
};

const summary = (a) => ({ id: a.id, title: a.title, company: a.company, status: a.status, url: a.url, appliedAt: a.appliedAt });

/**
 * Reminders that are due now:
 *   follow_up  an application with no news FOLLOW_UP_DAYS after applying (or after the last follow-up)
 *   next_step  a next-step / interview date that is today or has passed (not for rejected cards)
 */
export async function listReminders() {
  const now = new Date();
  const tomorrow = startOfTomorrow();
  const apps = await Application.findAll({
    where: {
      [Op.or]: [
        { status: 'applied', followUpAt: { [Op.lte]: now } },
        { status: { [Op.ne]: 'rejected' }, nextStepAt: { [Op.lt]: tomorrow } },
      ],
    },
    attributes: ['id', 'title', 'company', 'status', 'url', 'appliedAt', 'followUpAt', 'nextStepAt'],
  });
  const out = [];
  for (const a of apps) {
    if (a.status === 'applied' && a.followUpAt && a.followUpAt <= now) {
      out.push({ ...summary(a), kind: 'follow_up', dueAt: a.followUpAt });
    }
    if (a.status !== 'rejected' && a.nextStepAt && a.nextStepAt < tomorrow) {
      out.push({ ...summary(a), kind: 'next_step', dueAt: a.nextStepAt });
    }
  }
  return out.sort((x, y) => new Date(x.dueAt) - new Date(y.dueAt));
}
export const countReminders = async () => (await listReminders()).length;

/**
 * POST /api/applications/:id/follow-up { action: 'done' | 'snooze' | 'stop', days? }
 *   done    you followed up: remind again in FOLLOW_UP_DAYS
 *   snooze  remind again in `days` (default 2)
 *   stop    no more follow-up reminders for this card
 */
export async function followUp(id, { action, days } = {}) {
  const app = await findOr404(id);
  const now = new Date();
  if (action === 'done') app.followUpAt = addDays(now, config.reminders.followUpDays);
  else if (action === 'snooze') app.followUpAt = addDays(now, Math.min(Math.max(Number.parseInt(days, 10) || 2, 1), 30));
  else if (action === 'stop') app.followUpAt = null;
  else throw httpError(400, "action must be 'done', 'snooze' or 'stop'");
  await app.save();
  return app;
}

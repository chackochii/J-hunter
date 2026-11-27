// Application tracker cards: Saved → Applied → Interview → Offer / Rejected.
import db from '../../../models/index.js';
import { httpError } from '../../../utils/httpError.js';
import { APPLICATION_STATUSES } from '../model/application.js';

const { Application, Job } = db;

/** Record a status change in the card's timeline and stamp appliedAt the first time. */
export function addTimeline(app, status) {
  const timeline = Array.isArray(app.timeline) ? [...app.timeline] : [];
  if (timeline.at(-1)?.status !== status) timeline.push({ status, at: new Date().toISOString() });
  app.timeline = timeline;
  if (status === 'applied' && !app.appliedAt) app.appliedAt = new Date();
}

/** Allowed, trimmed fields from a request body. */
const pick = (body = {}) => {
  const out = {};
  for (const k of ['title', 'company', 'location', 'url', 'source', 'notes']) {
    if (body[k] !== undefined) out[k] = body[k] === null ? null : String(body[k]).slice(0, k === 'notes' ? 20_000 : 1000);
  }
  for (const k of ['appliedAt', 'nextStepAt']) {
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
  await app.save();
  return app;
}

export async function updateApplication(id, body = {}) {
  const app = await findOr404(id);
  app.set(pick(body));
  if (body.status !== undefined) {
    if (!APPLICATION_STATUSES.includes(body.status)) throw httpError(400, 'Invalid status');
    if (body.status !== app.status) {
      app.status = body.status;
      addTimeline(app, app.status);
    }
  }
  await app.save();
  return app;
}

export async function deleteApplication(id) {
  const n = await Application.destroy({ where: { id } });
  if (!n) throw httpError(404, 'Application not found');
}

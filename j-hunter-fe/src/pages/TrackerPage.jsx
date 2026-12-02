import { useCallback, useEffect, useState } from 'react';
import {
  createApplication,
  deleteApplication,
  followUp,
  listApplications,
  listReminders,
  updateApplication,
} from '@/services/api/applicationsApi';
import { MARKET_LABEL, STATUSES } from '@/constants/jobs';
import { formatDate, timeAgo } from '@/utils/format';
import { useToast } from '@/hooks/useToast';
import { useStats } from '@/hooks/useStats';
import Icon from '@/components/Icon';
import Modal from '@/components/Modal';

const toInputDate = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');
const EMPTY = { title: '', company: '', location: '', url: '', source: '', status: 'saved', notes: '', appliedAt: '', nextStepAt: '', followUpAt: '' };
const isDue = (date) => Boolean(date) && new Date(date) <= new Date();

/** Follow-ups and next steps that are due, with one-click actions. */
function Reminders({ items, onAction, onOpen }) {
  if (!items.length) return null;
  return (
    <section className="reminders" aria-label="Reminders">
      <h2>Due now <span className="column-count">{items.length}</span></h2>
      {items.map((r) => (
        <div key={`${r.id}-${r.kind}`} className="reminder">
          <Icon name={r.kind === 'follow_up' ? 'bell' : 'clock'} size={16} />
          <div className="reminder-text">
            <strong>{r.kind === 'follow_up' ? 'Follow up' : 'Next step'}:</strong>{' '}
            <button className="link-btn" onClick={() => onOpen(r.id)}>{r.title}</button> · {r.company}
            <span className="muted small">
              {' '}· {r.kind === 'follow_up' ? `applied ${timeAgo(r.appliedAt)}, no news since` : `due ${formatDate(r.dueAt)}`}
            </span>
          </div>
          <div className="reminder-actions">
            {r.kind === 'follow_up' ? (
              <>
                <button className="btn btn-sm" onClick={() => onAction(r, 'done')} title="You followed up: remind again in a week">
                  <Icon name="check" size={13} /> Followed up
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => onAction(r, 'snooze')}>In 2 days</button>
                <button className="btn btn-ghost btn-sm" onClick={() => onAction(r, 'stop')}>Stop reminding</button>
              </>
            ) : (
              <button className="btn btn-sm" onClick={() => onOpen(r.id)}>Update card</button>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

function ApplicationForm({ initial, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    ...initial,
    appliedAt: toInputDate(initial?.appliedAt),
    nextStepAt: toInputDate(initial?.nextStepAt),
    followUpAt: toInputDate(initial?.followUpAt),
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const isNew = !initial?.id;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...form,
        appliedAt: form.appliedAt || null,
        nextStepAt: form.nextStepAt || null,
        followUpAt: form.followUpAt || null,
        url: form.url || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isNew ? 'Add a job to your tracker' : 'Edit application'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              <Icon name="trash" size={14} /> Delete
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="app-form" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <form id="app-form" className="form-grid" onSubmit={submit}>
        {isNew && (
          <p className="muted small span-2">
            For jobs you found yourself — LinkedIn, Naukri, referrals, company sites.
          </p>
        )}
        <label>Job title<input required value={form.title} onChange={set('title')} disabled={!isNew && Boolean(initial.jobId)} /></label>
        <label>Company<input required value={form.company} onChange={set('company')} disabled={!isNew && Boolean(initial.jobId)} /></label>
        <label>Location<input value={form.location || ''} onChange={set('location')} placeholder="Bengaluru / Remote" /></label>
        <label>Found on<input value={form.source || ''} onChange={set('source')} placeholder="LinkedIn, Naukri, referral…" /></label>
        <label className="span-2">Link<input type="url" value={form.url || ''} onChange={set('url')} placeholder="https://…" /></label>
        <label>Status
          <select value={form.status} onChange={set('status')}>
            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label>Applied on<input type="date" value={form.appliedAt} onChange={set('appliedAt')} /></label>
        <label>Next step / interview date<input type="date" value={form.nextStepAt} onChange={set('nextStepAt')} /></label>
        {form.status === 'applied' ? (
          <label title="Set automatically a week after applying. Clear it to stop reminders for this card.">
            Remind me to follow up on<input type="date" value={form.followUpAt} onChange={set('followUpAt')} />
          </label>
        ) : <span />}
        <label className="span-2">Notes<textarea rows={5} value={form.notes || ''} onChange={set('notes')} placeholder="Recruiter name, salary discussed, interview rounds, follow-ups…" /></label>
        {!isNew && initial.timeline?.length > 0 && (
          <div className="span-2 timeline">
            {initial.timeline.map((t) => (
              <span key={`${t.status}-${t.at}`}>{STATUSES.find((s) => s.key === t.status)?.label} · {formatDate(t.at)}</span>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
}

export default function TrackerPage() {
  const { toast } = useToast();
  const { reload } = useStats();
  const [apps, setApps] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // application object, or {} for new
  const [dragOver, setDragOver] = useState(null);
  // Phones show one column at a time, chosen from the status tabs.
  const [column, setColumn] = useState('saved');

  const loadReminders = useCallback(() => listReminders().then(setReminders).catch(() => {}), []);
  const load = useCallback(async () => {
    try {
      setApps(await listApplications());
      await loadReminders();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    } finally {
      setLoading(false);
    }
  }, [toast, loadReminders]);
  useEffect(() => { load(); }, [load]);

  const onReminder = async (r, action) => {
    try {
      const saved = await followUp(r.id, action, action === 'snooze' ? 2 : undefined);
      setApps((list) => list.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)));
      toast(
        action === 'done' ? `Noted. You'll be reminded again in a week.` : action === 'snooze' ? 'Reminder moved to 2 days from now' : 'No more follow-up reminders for this card',
        { tone: 'good' },
      );
      await loadReminders();
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const move = async (id, status) => {
    const app = apps.find((a) => a.id === id);
    if (!app || app.status === status) return;
    setApps((list) => list.map((a) => (a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a)));
    try {
      const saved = await updateApplication(id, { status });
      setApps((list) => list.map((a) => (a.id === id ? { ...a, ...saved } : a)));
      loadReminders();
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
      load();
    }
  };

  const save = async (data) => {
    try {
      if (editing?.id) {
        const saved = await updateApplication(editing.id, data);
        setApps((list) => list.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)));
      } else {
        const created = await createApplication(data);
        setApps((list) => [created, ...list]);
      }
      setEditing(null);
      loadReminders();
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${editing.title}" from your tracker?`)) return;
    try {
      await deleteApplication(editing.id);
      setApps((list) => list.filter((a) => a.id !== editing.id));
      setEditing(null);
      loadReminders();
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const byStatus = (s) => apps.filter((a) => a.status === s).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Application tracker</h1>
          <p className="muted">Move cards between stages as you go. Save jobs from the Jobs page, or add ones you found elsewhere.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({})}>
          <Icon name="plus" size={15} /> Add job
        </button>
      </div>

      <Reminders items={reminders} onAction={onReminder} onOpen={(id) => setEditing(apps.find((a) => a.id === id) || null)} />

      {loading ? (
        <div className="loading">Loading…</div>
      ) : (
        <>
        <div className="board-tabs" role="tablist" aria-label="Status">
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={column === s.key}
              className={`board-tab ${column === s.key ? 'active' : ''}`}
              onClick={() => setColumn(s.key)}
            >
              <span className={`status-dot st-${s.key}`} />
              {s.label}
              <span className="column-count">{byStatus(s.key).length}</span>
            </button>
          ))}
        </div>
        <div className="board">
          {STATUSES.map((s) => {
            const cards = byStatus(s.key);
            return (
              <section
                key={s.key}
                className={`column col-${s.key} ${column === s.key ? 'is-current' : ''} ${dragOver === s.key ? 'drag-over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(s.key); }}
                onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragOver(null)}
                onDrop={(e) => { e.preventDefault(); setDragOver(null); move(e.dataTransfer.getData('text/plain'), s.key); }}
              >
                <header className="column-head">
                  <span className={`status-dot st-${s.key}`} />
                  {s.label}
                  <span className="column-count">{cards.length}</span>
                </header>
                <div className="column-body">
                  {cards.map((a) => (
                    <div
                      key={a.id}
                      className="kanban-card"
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); e.dataTransfer.effectAllowed = 'move'; }}
                      onClick={() => setEditing(a)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setEditing(a)}
                    >
                      <div className="kanban-title">{a.title}</div>
                      <div className="kanban-company">{a.company}</div>
                      <div className="kanban-meta">
                        {a.status === 'applied' && isDue(a.followUpAt) && <span className="chip chip-due">Follow up due</span>}
                        {a.status !== 'rejected' && a.nextStepAt && isDue(new Date(a.nextStepAt).setHours(0, 0, 0, 0)) && (
                          <span className="chip chip-due">Next step due</span>
                        )}
                        {a.job?.score !== undefined && a.job?.score !== null && <span className="chip chip-match">{a.job.score}% match</span>}
                        {a.market && <span className="chip">{MARKET_LABEL[a.market]}</span>}
                        {!a.market && a.location && <span className="chip">{a.location}</span>}
                      </div>
                      {a.notes && <p className="kanban-notes">{a.notes}</p>}
                      <div className="kanban-foot">
                        <span>{a.source}</span>
                        <span>
                          {a.nextStepAt
                            ? `Next: ${formatDate(a.nextStepAt)}`
                            : a.appliedAt
                              ? `Applied ${formatDate(a.appliedAt)}`
                              : `Updated ${timeAgo(a.updatedAt)}`}
                        </span>
                      </div>
                      {a.url && (
                        <a className="kanban-link" href={a.url} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
                          Open posting <Icon name="external" size={12} />
                        </a>
                      )}
                      {/* Touch screens can't drag a card: move it with this menu instead (hidden with a mouse). */}
                      <select
                        className="kanban-move"
                        aria-label={`Move ${a.title} to another status`}
                        value={a.status}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => move(a.id, e.target.value)}
                      >
                        {STATUSES.map((st) => (
                          <option key={st.key} value={st.key}>{st.key === a.status ? `Status: ${st.label}` : `Move to ${st.label}`}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {cards.length === 0 && <p className="column-empty">No cards here yet</p>}
                </div>
              </section>
            );
          })}
        </div>
        </>
      )}

      {editing && <ApplicationForm initial={editing} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />}
    </div>
  );
}

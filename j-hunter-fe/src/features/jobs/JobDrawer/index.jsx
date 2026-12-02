import { useEffect, useRef, useState } from 'react';
import { getJob } from '@/services/api/jobsApi';
import Icon from '@/components/Icon';
import ScoreRing from '@/components/ScoreRing';
import { Logo, SalaryBadge, SourceLinks } from '@/features/jobs/JobCard';
import HideButton from '@/features/jobs/HideMenu';
import { HIDE_REASON_LABEL, MARKET_LABEL, STATUS_LABEL, WORK_MODE_LABEL } from '@/constants/jobs';
import { eligibilityBadge, formatDate } from '@/utils/format';

const PARTS = [
  ['skills', 'Skills', 50],
  ['role', 'Role / title', 20],
  ['experience', 'Experience fit', 20],
  ['freshness', 'Freshness', 10],
];

/**
 * A job's details. `variant="drawer"` (default) slides over the page and closes on Escape or a click
 * outside; `variant="pane"` sits next to the list in the split view.
 */
export default function JobDrawer({ jobId, onClose, onTrack, onHide, variant = 'drawer' }) {
  const pane = variant === 'pane';
  const scroller = useRef(null);
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    setJob(null);
    setError(null);
    if (scroller.current) scroller.current.scrollTop = 0;
    getJob(jobId).then((j) => alive && setJob(j)).catch((e) => alive && setError(e.message));
    const onKey = (e) => e.key === 'Escape' && !pane && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [jobId, onClose, pane]);

  const d = job?.scoreDetails || {};
  const elig = job && eligibilityBadge(job);
  const status = job?.application?.status;

  const track = async (s) => {
    const app = await onTrack(job, s);
    if (app) setJob((j) => ({ ...j, application: app }));
  };

  return (
    <div className={pane ? 'drawer-pane-wrap' : 'drawer-backdrop'} onMouseDown={(e) => !pane && e.target === e.currentTarget && onClose()}>
      <aside
        ref={scroller}
        className={`drawer ${pane ? 'drawer-pane' : ''}`}
        role={pane ? 'region' : 'dialog'}
        aria-modal={pane ? undefined : 'true'}
        aria-label="Job details"
      >
        {!pane && <button className="drawer-close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>}
        {error && <p className="error">{error}</p>}
        {!job && !error && <div className="loading">Loading…</div>}
        {job && (
          <>
            <header className="drawer-head">
              <Logo src={job.companyLogo} name={job.company} size={48} />
              <div>
                <h2>{job.title}</h2>
                <p className="muted">
                  <strong>{job.company}</strong> · {job.location || '—'}
                </p>
                <div className="badges">
                  <span className="badge badge-plain">{MARKET_LABEL[job.market]}</span>
                  <span className={`badge mode-${job.workMode}`}>{WORK_MODE_LABEL[job.workMode]}</span>
                  {elig && <span className={`badge badge-${elig.tone}`}>{elig.text}</span>}
                  <SalaryBadge job={job} />
                  {job.hidden && <span className="badge badge-muted">Hidden · {HIDE_REASON_LABEL[job.hiddenReason] || 'no reason'}</span>}
                  {job.employmentType && <span className="badge badge-plain">{job.employmentType}</span>}
                  {status && <span className={`badge badge-status st-${status}`}>{STATUS_LABEL[status]}</span>}
                </div>
              </div>
            </header>

            <div className="drawer-actions">
              <a className="btn btn-primary" href={job.url} target="_blank" rel="noopener">
                Open &amp; apply <Icon name="external" size={15} />
              </a>
              <button className="btn" onClick={() => track('saved')} disabled={Boolean(status)}>
                <Icon name="bookmark" size={15} /> {status ? 'In tracker' : 'Save'}
              </button>
              <button className="btn" onClick={() => track('applied')} disabled={status && status !== 'saved'}>
                <Icon name="check" size={15} /> Mark applied
              </button>
              {!job.hidden && (
                <HideButton
                  job={job}
                  className="btn btn-ghost"
                  iconSize={15}
                  align="left"
                  onHide={(j, opts) => { onHide(j, opts); onClose(); }}
                />
              )}
            </div>

            <section className="match-box">
              <div className="match-top">
                <ScoreRing score={job.score} size={64} />
                <div>
                  <h3>Why this score</h3>
                  <ul className="reason-list">
                    {(d.reasons || []).map((r) => <li key={r}>{r}</li>)}
                  </ul>
                </div>
              </div>
              <div className="bars">
                {PARTS.map(([k, label, max]) => (
                  <div className="bar-row" key={k}>
                    <span>{label}</span>
                    <div className="bar"><div style={{ width: `${((d.breakdown?.[k] || 0) / max) * 100}%` }} /></div>
                    <span className="num">{d.breakdown?.[k] ?? 0}/{max}</span>
                  </div>
                ))}
                {(d.breakdown?.bonus > 0 || d.breakdown?.penalty > 0) && (
                  <p className="muted small">
                    {d.breakdown.bonus > 0 && `+${d.breakdown.bonus} preferred city. `}
                    {d.breakdown.penalty > 0 && `−${d.breakdown.penalty} for avoid-keywords.`}
                  </p>
                )}
              </div>
              {d.matched?.length > 0 && (
                <div className="skills">
                  {d.matched.map((s) => <span key={s} className="chip chip-match">{s}</span>)}
                </div>
              )}
              {d.titleOnly ? (
                <p className="muted small">
                  The source gave no description, so this score comes from the title alone. Open the posting to see what it asks for.
                </p>
              ) : (
                d.coverage !== undefined && d.matched?.length > 0 && (
                  <p className="muted small">
                    Your skills cover about <strong>{d.coverage}%</strong> of the stack this job names.
                  </p>
                )
              )}
              {d.missingStack?.length > 0 && (
                <div className="skills">
                  <span className="muted small">Also asks for:</span>
                  {d.missingStack.map((s) => <span key={s} className="chip chip-missing">{s}</span>)}
                </div>
              )}
              {d.missingCore?.length > 0 && (
                <p className="muted small">Your core skills it doesn't mention: {d.missingCore.join(', ')}</p>
              )}
            </section>

            <p className="muted small">
              <SourceLinks sources={job.sources} />
              {job.postedAt && <> · posted {formatDate(job.postedAt)}</>} · first seen {formatDate(job.firstSeenAt)}
            </p>

            {job.descriptionHtml ? (
              <div className="description" dangerouslySetInnerHTML={{ __html: job.descriptionHtml }} />
            ) : (
              <p className="description">{job.excerpt || 'No description provided by the source — open the original posting.'}</p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

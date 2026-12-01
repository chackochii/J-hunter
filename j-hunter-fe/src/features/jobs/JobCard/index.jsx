import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '@/components/Icon';
import ScoreRing from '@/components/ScoreRing';
import HideButton from '@/features/jobs/HideMenu';
import { HIDE_REASON_LABEL, STATUS_LABEL, WORK_MODE_LABEL } from '@/constants/jobs';
import { eligibilityBadge, formatLpa, formatSalary, timeAgo } from '@/utils/format';

export function Logo({ src, name, size = 40 }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?')
    .split(/\s+/)
    .filter((w) => /[a-z0-9]/i.test(w[0] || ''))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return src && !failed ? (
    <img className="logo" src={src} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  ) : (
    <div className="logo logo-fallback" style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials || '?'}</div>
  );
}

/** "via" links. Attribution is required by several sources (Remotive, Remote OK, Jobicy…). */
export function SourceLinks({ sources = [] }) {
  const unique = sources.filter((s, i) => sources.findIndex((x) => x.name === s.name) === i);
  return (
    <span className="via">
      via{' '}
      {unique.map((s, i) => (
        <span key={`${s.key}-${s.url}`}>
          {i > 0 && ', '}
          <a href={s.url} target="_blank" rel="noopener">{s.name}</a>
        </span>
      ))}
    </span>
  );
}

/** Salary badge, with the INR-per-year conversion as a tooltip (or as the text when only that is known). */
export function SalaryBadge({ job }) {
  const salary = formatSalary(job);
  const lpa = formatLpa(job);
  if (!salary && !lpa) return null;
  const isLpaAlready = /LPA$/.test(salary);
  return (
    <span className="badge badge-salary" title={lpa && !isLpaAlready ? `${lpa} (converted, approximate)` : undefined}>
      {salary || lpa}
    </span>
  );
}

export default function JobCard({ job, onOpen, onTrack, onHide, onUnhide }) {
  const elig = eligibilityBadge(job);
  const matched = job.scoreDetails?.matched || [];
  const reasons = (job.scoreDetails?.reasons || []).filter((r) => !r.startsWith('Matches') && !r.startsWith('Scored on the title'));
  const status = job.application?.status;

  return (
    <article className={`job-card ${job.isNew ? 'is-new' : ''}`}>
      <ScoreRing score={job.score} />
      <div className="job-main">
        <div className="job-head">
          <Logo src={job.companyLogo} name={job.company} size={36} />
          <div className="job-titles">
            <button className="job-title" onClick={() => onOpen(job)}>{job.title}</button>
            <div className="job-sub">
              <strong>{job.company}</strong>
              {job.location && (
                <span className="dot-sep" title={job.location.length > 70 ? job.location : undefined}>
                  <Icon name="pin" size={13} /> {job.location.length > 70 ? `${job.location.slice(0, 68)}…` : job.location}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="badges">
          {job.isNew && <span className="badge badge-new">New</span>}
          {status && <span className={`badge badge-status st-${status}`}>{STATUS_LABEL[status]}</span>}
          <span className={`badge mode-${job.workMode}`}>{WORK_MODE_LABEL[job.workMode]}</span>
          {job.hidden && <span className="badge badge-muted">Hidden · {HIDE_REASON_LABEL[job.hiddenReason] || 'no reason'}</span>}
          {elig && <span className={`badge badge-${elig.tone}`}>{elig.text}</span>}
          <SalaryBadge job={job} />
          {job.employmentType && <span className="badge badge-plain">{job.employmentType}</span>}
          {job.scoreDetails?.titleOnly && (
            <span className="badge badge-muted" title="The source gave no description, so the score comes from the title alone. Open the posting to see the full requirements.">
              Scored on title only
            </span>
          )}
          <span className="badge badge-plain" title={job.postedAt ? `Posted ${new Date(job.postedAt).toLocaleString()}` : 'First seen'}>
            <Icon name="clock" size={12} /> {timeAgo(job.postedAt || job.firstSeenAt)}
          </span>
        </div>

        {matched.length > 0 && (
          <div className="skills">
            {matched.slice(0, 8).map((s) => <span key={s} className="chip chip-match">{s}</span>)}
            {matched.length > 8 && <span className="chip">+{matched.length - 8}</span>}
          </div>
        )}
        {reasons.length > 0 && <p className="reasons">{reasons.slice(0, 2).join(' · ')}</p>}

        <div className="job-foot">
          <SourceLinks sources={job.sources} />
        </div>
      </div>

      <div className="job-actions">
        <a className="btn btn-primary btn-sm" href={job.url} target="_blank" rel="noopener" title="Open the original posting">
          Open <Icon name="external" size={14} />
        </a>
        <button className={`btn btn-sm ${status ? 'btn-active' : ''}`} onClick={() => onTrack(job, 'saved')} disabled={Boolean(status)} title="Save to tracker">
          <Icon name="bookmark" size={14} /> {status ? 'Tracked' : 'Save'}
        </button>
        <button className="btn btn-sm" onClick={() => onTrack(job, 'applied')} disabled={status && status !== 'saved'} title="Mark as applied">
          <Icon name="check" size={14} /> Applied
        </button>
        {!job.hidden && <HideButton job={job} onHide={onHide} />}
        {job.hidden && job.hiddenReason !== 'rule' && (
          <button className="btn btn-ghost btn-sm" onClick={() => onUnhide(job)} title="Show this job again">
            <Icon name="eye" size={14} /> Unhide
          </button>
        )}
        {job.hidden && job.hiddenReason === 'rule' && (
          <Link className="btn btn-ghost btn-sm" to="/profile#hide-lists" title="Hidden by a company or title word in your hide lists">
            <Icon name="eye" size={14} /> Edit lists
          </Link>
        )}
      </div>
    </article>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '@/components/Icon';
import ScoreRing from '@/components/ScoreRing';
import HideButton from '@/features/jobs/HideMenu';
import { HIDE_REASON_LABEL, STATUS_LABEL, WORK_MODE_LABEL } from '@/constants/jobs';
import { eligibilityBadge, formatLpa, formatSalary, formatShortDate } from '@/utils/format';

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

// Company careers boards: the job is the company's own posting.
const OWN_BOARDS = new Set(['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'recruitee', 'workday']);
const isOwnPosting = (job) => (job.sources || []).some((s) => OWN_BOARDS.has(s.key)) || OWN_BOARDS.has(job.source);

/** The green check after a company name: the job comes from the company's own careers page. */
export function VerifiedMark() {
  return (
    <span className="verified" title="Posted on the company's own careers page" aria-label="Company's own posting">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 1.5l2.3 1.7 2.8-.3 1.1 2.6 2.6 1.1-.3 2.8 1.7 2.3-1.7 2.3.3 2.8-2.6 1.1-1.1 2.6-2.8-.3L12 22.5l-2.3-1.7-2.8.3-1.1-2.6-2.6-1.1.3-2.8L1.8 12l1.7-2.3-.3-2.8 2.6-1.1 1.1-2.6 2.8.3z"
        />
        <path d="m7.8 12.3 2.8 2.8 5.6-5.8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const expText = (job) =>
  job.expMin !== null && job.expMin !== undefined
    ? `${job.expMin}${job.expMax !== null && job.expMax !== undefined && job.expMax !== job.expMin ? `–${job.expMax}` : '+'} yrs`
    : null;

const shortPlace = (loc = '') => {
  const first = loc.split(/\s*[/|;]\s*/)[0] || '';
  return first.length > 30 ? `${first.slice(0, 28)}…` : first;
};

/**
 * One job as a card in the jobs grid: logo, posting date, save and hide buttons; company, title, a line
 * of facts, the salary; then the match score, how many of your skills it names, and Details. The whole
 * card opens the job, except its own buttons and links. `selected`: the job open in the details panel.
 */
export default function JobCard({ job, onOpen, onTrack, onHide, onUnhide, selected = false }) {
  const elig = eligibilityBadge(job);
  const matched = job.scoreDetails?.matched || [];
  const status = job.application?.status;
  const salary = formatSalary(job) || formatLpa(job);
  const facts = [shortPlace(job.location), WORK_MODE_LABEL[job.workMode], expText(job)].filter(Boolean);

  return (
    <article
      className={`jcard ${selected ? 'selected' : ''} ${job.isNew ? 'is-new' : ''}`}
      aria-current={selected ? 'true' : undefined}
      onClick={(e) => !e.target.closest('a, button, input, .hide-wrap, .popover') && onOpen(job)}
    >
      <div className="jcard-top">
        <Logo src={job.companyLogo} name={job.company} size={46} />
        <span className="date-pill" title={job.postedAt ? `Posted ${new Date(job.postedAt).toLocaleString()}` : 'First seen'}>
          {formatShortDate(job.postedAt || job.firstSeenAt)}
        </span>
        {job.isNew && <span className="new-pill">New</span>}
        <span className="spacer" />
        {!job.hidden && (
          <HideButton job={job} onHide={onHide} className="round-btn round-sm" iconSize={16} label={false} />
        )}
        <button
          type="button"
          className={`round-btn round-sm ${status ? 'is-on' : ''}`}
          onClick={() => !status && onTrack(job, 'saved')}
          aria-pressed={Boolean(status)}
          aria-label={status ? `In your tracker: ${STATUS_LABEL[status]}` : 'Save to tracker'}
          title={status ? `In your tracker: ${STATUS_LABEL[status]}` : 'Save to tracker'}
        >
          <Icon name="bookmark" size={16} />
        </button>
      </div>

      <div className="jcard-company">
        <span className="jcard-company-name">{job.company}</span>
        {isOwnPosting(job) && <VerifiedMark />}
        {status && <span className={`badge badge-status st-${status}`}>{STATUS_LABEL[status]}</span>}
      </div>
      <h3 className="jcard-title">
        <button type="button" className="job-title" onClick={() => onOpen(job)}>{job.title}</button>
      </h3>

      <div className="jcard-facts">
        {facts.map((x) => <span key={x}>{x}</span>)}
        {elig && <span className={`tone-${elig.tone}`}>{elig.text}</span>}
        {job.hidden && <span>Hidden · {HIDE_REASON_LABEL[job.hiddenReason] || 'no reason'}</span>}
        {job.scoreDetails?.titleOnly && <span title="The source gave no description, so the score comes from the title alone.">Title-only score</span>}
      </div>
      <div className="jcard-pay">{salary || <span className="muted">Salary not listed</span>}</div>

      <div className="jcard-foot">
        <span className="jstat" title={`Match score ${job.score}/100`}>
          <ScoreRing score={job.score} size={30} />
          <span>match</span>
        </span>
        <span className="jstat" title={matched.length ? `Your skills it names: ${matched.join(', ')}` : 'None of your skills named'}>
          <Icon name="check" size={16} />
          <span>{matched.length} {matched.length === 1 ? 'skill' : 'skills'}</span>
        </span>
        <span className="spacer" />
        {job.hidden && job.hiddenReason !== 'rule' && (
          <button type="button" className="btn btn-sm jcard-alt" onClick={() => onUnhide(job)}>Unhide</button>
        )}
        {job.hidden && job.hiddenReason === 'rule' && (
          <Link className="btn btn-sm jcard-alt" to="/profile#hide-lists" title="Hidden by a company or title word in your hide lists">Lists</Link>
        )}
        <button type="button" className="btn btn-primary btn-sm jcard-details" onClick={() => onOpen(job)}>Details</button>
      </div>
    </article>
  );
}

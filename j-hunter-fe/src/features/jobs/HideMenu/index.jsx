import { useEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { HIDE_REASONS, OTHER_STACKS } from '@/constants/jobs';

const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRx = (w) =>
  new RegExp(`${/^[a-z0-9]/i.test(w) ? '(^|[^a-z0-9])' : ''}${escRx(w)}${/[a-z0-9]$/i.test(w) ? '([^a-z0-9]|$)' : ''}`, 'i');

/** The first "other" main stack named in a title ("React Native Developer" → "React Native"). */
const detectStack = (title = '') => OTHER_STACKS.find((w) => wordRx(w).test(title)) || '';

/**
 * "Not interested because…" for one job. Reasons without options hide at once. "Wrong tech stack" and
 * "Company" can also add a rule to your profile that hides every similar job, now and in future refreshes.
 * Calls onHide({ reason, blockCompany?, hideTitleWord? }).
 */
function HideMenu({ job, onHide, onClose, align = 'right' }) {
  const ref = useRef(null);
  const [reason, setReason] = useState(null);
  const [word, setWord] = useState(() => detectStack(job.title));
  const [alsoWord, setAlsoWord] = useState(false);
  const [alsoCompany, setAlsoCompany] = useState(false);

  useEffect(() => {
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && onClose();
    const onKey = (e) => e.key === 'Escape' && (e.stopPropagation(), onClose());
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const hasOptions = (key) => key === 'wrong_stack' || (key === 'company' && job.company && job.company !== 'Unknown');
  const pick = (key) => (hasOptions(key) ? setReason(key) : onHide({ reason: key }));
  const confirm = () =>
    onHide({
      reason,
      blockCompany: reason === 'company' && alsoCompany ? true : undefined,
      hideTitleWord: reason === 'wrong_stack' && alsoWord && word.trim() ? word.trim() : undefined,
    });

  return (
    <div className={`popover hide-menu align-${align}`} ref={ref} role="dialog" aria-label="Hide this job">
      <h3>Not interested because…</h3>
      <div className="reason-btns">
        {HIDE_REASONS.map((r) => (
          <button key={r.key} type="button" className={`reason-btn ${reason === r.key ? 'active' : ''}`} onClick={() => pick(r.key)}>
            {r.label}
            {hasOptions(r.key) && <span className="muted small">…</span>}
          </button>
        ))}
      </div>

      {reason === 'wrong_stack' && (
        <label className="hide-rule">
          <input type="checkbox" checked={alsoWord} onChange={(e) => setAlsoWord(e.target.checked)} />
          <span>
            Also hide every job with{' '}
            <input className="hide-word" value={word} placeholder="e.g. .NET" onChange={(e) => { setWord(e.target.value); setAlsoWord(Boolean(e.target.value.trim())); }} />{' '}
            in the title
          </span>
        </label>
      )}
      {reason === 'company' && (
        <label className="hide-rule">
          <input type="checkbox" checked={alsoCompany} onChange={(e) => setAlsoCompany(e.target.checked)} />
          <span>Also hide every job from <strong>{job.company}</strong></span>
        </label>
      )}

      {reason && (
        <div className="popover-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={confirm}>Hide</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        </div>
      )}
      <p className="muted small hide-foot">Your hide lists are on the Profile page.</p>
    </div>
  );
}

/** A Hide button that opens the reason menu. onHide(job, { reason, blockCompany?, hideTitleWord? }). */
/** `label={false}`: only the icon (the round button on job cards). */
export default function HideButton({ job, onHide, className = 'btn btn-ghost btn-sm', iconSize = 14, align, label = true }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="hide-wrap">
      <button
        type="button"
        className={className}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={label ? undefined : 'Hide this job'}
        title="Hide this job"
      >
        <Icon name="eyeOff" size={iconSize} />{label && ' Hide'}
      </button>
      {open && (
        <HideMenu
          job={job}
          align={align}
          onClose={() => setOpen(false)}
          onHide={(opts) => {
            setOpen(false);
            onHide(job, opts);
          }}
        />
      )}
    </div>
  );
}

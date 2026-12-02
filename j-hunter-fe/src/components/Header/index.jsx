import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Icon from '@/components/Icon';
import { getProfile } from '@/services/api/profileApi';
import { useStats } from '@/hooks/useStats';
import { useTheme } from '@/hooks/useTheme';
import { timeAgo } from '@/utils/format';

function AlertsMenu({ stats, onClose }) {
  const { markSeen } = useStats();
  const navigate = useNavigate();
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');

  return (
    <div className="popover" role="dialog" aria-label="Alerts">
      <h3>Since your last visit</h3>
      <p className="muted small">Last marked seen {timeAgo(stats.lastVisitAt)}</p>
      <div className="alert-stats">
        <div><strong>{stats.newSinceVisit}</strong><span>new jobs</span></div>
        <div><strong>{stats.newHighMatch}</strong><span>matches ≥ {stats.alertMinScore}%</span></div>
      </div>
      <div className="popover-actions">
        <button className="btn btn-primary btn-sm" onClick={() => { navigate(`/?new=1&min=${stats.alertMinScore}`); onClose(); }}>
          Show strong matches
        </button>
        <button className="btn btn-sm" onClick={() => { navigate('/?new=1'); onClose(); }}>All new</button>
        <button className="btn btn-ghost btn-sm" onClick={async () => { await markSeen(); onClose(); }}>Mark all seen</button>
      </div>
      {stats.reminders > 0 && (
        <div className="popover-reminders">
          <Icon name="clock" size={15} />
          <span>
            <strong>{stats.reminders}</strong> tracker {stats.reminders === 1 ? 'reminder is' : 'reminders are'} due
          </span>
          <button className="btn btn-sm" onClick={() => { navigate('/tracker'); onClose(); }}>Open tracker</button>
        </div>
      )}
      <div className="popover-foot">
        {perm === 'granted' && <span className="muted small">Desktop notifications are on.</span>}
        {perm === 'default' && (
          <button className="link-btn small" onClick={async () => setPerm(await Notification.requestPermission())}>
            Turn on desktop notifications
          </button>
        )}
        {perm === 'denied' && <span className="muted small">Notifications are blocked in this browser.</span>}
      </div>
    </div>
  );
}

/** "Asha Verma" → "AV"; nothing → null (the avatar shows a person icon). */
const initialsOf = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || null;

export default function Header() {
  const { stats, error, dataVersion, triggerRefresh } = useStats();
  const { resolved: theme, toggle: toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const ref = useRef(null);

  // The profile name for the avatar (reloaded when the data changes, e.g. after saving the profile).
  useEffect(() => {
    getProfile().then((p) => setName(p?.name || '')).catch(() => {});
  }, [dataVersion]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const r = stats?.refresh;
  const lastRun = stats?.lastRun;
  const bellCount = (stats?.newHighMatch || 0) + (stats?.reminders || 0);
  const tracked = stats?.applications ? Object.values(stats.applications).reduce((a, b) => a + b, 0) : 0;
  const initials = initialsOf(name);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink to="/" className="brand">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          <span>J-Hunter</span>
        </NavLink>

        {/* Pills in the middle on wide screens; the tab bar at the bottom of a phone (styles/app.css). */}
        <nav className="nav">
          <NavLink to="/" end><Icon name="briefcase" size={17} /> Find jobs</NavLink>
          <NavLink to="/tracker">
            <Icon name="columns" size={17} /> Tracker
            {tracked > 0 && <span className="nav-count">{tracked}</span>}
            {stats?.reminders > 0 && (
              <span className="nav-count nav-due" title={`${stats.reminders} follow-up or next-step reminder(s) due`}>
                {stats.reminders} due
              </span>
            )}
          </NavLink>
          <NavLink to="/sources"><Icon name="layers" size={17} /> Sources</NavLink>
          <NavLink to="/profile"><Icon name="user" size={17} /> Profile</NavLink>
        </nav>

        <div className="topbar-right">
          {error && <span className="pill pill-bad" title={error}>API offline</span>}
          <span className="refresh-state muted small">
            {r?.running
              ? `Refreshing… ${r.done}/${r.total}`
              : lastRun?.finishedAt
                ? `Updated ${timeAgo(lastRun.finishedAt)}`
                : 'Never refreshed'}
          </span>
          <button
            className="round-btn"
            onClick={() => triggerRefresh()}
            disabled={r?.running}
            aria-label={r?.running ? 'Refreshing' : 'Refresh jobs'}
            title="Fetch sources that are due (respects each source's rate limit)"
          >
            <Icon name="refresh" size={18} className={r?.running ? 'spin' : ''} />
          </button>
          <button
            className="round-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <div className="alerts" ref={ref}>
            <button className="round-btn" onClick={() => setOpen((o) => !o)} aria-label="Alerts" aria-expanded={open}>
              <Icon name="bell" size={18} />
              {bellCount > 0 && <span className="bell-count">{bellCount > 99 ? '99+' : bellCount}</span>}
            </button>
            {open && stats && <AlertsMenu stats={stats} onClose={() => setOpen(false)} />}
          </div>
          <Link to="/profile" className="avatar" title={name ? `${name}: your profile` : 'Your profile'} aria-label="Your profile">
            {initials || <Icon name="user" size={18} />}
          </Link>
        </div>
      </div>
    </header>
  );
}

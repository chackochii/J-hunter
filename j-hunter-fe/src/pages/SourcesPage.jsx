import { useEffect, useState } from 'react';
import { listSources } from '@/services/api/sourcesApi';
import { MARKET_LABEL } from '@/constants/jobs';
import { formatDate, timeAgo } from '@/utils/format';
import { useStats } from '@/hooks/useStats';
import Icon from '@/components/Icon';
import CompanyManager from '@/features/sources/CompanyManager';

const STATUS = {
  ok: { tone: 'good', text: 'OK' },
  error: { tone: 'bad', text: 'Error' },
  disabled: { tone: 'muted', text: 'Needs API key' },
  skipped: { tone: 'muted', text: 'Skipped' },
};

function SourceCard({ s, running, onFetch }) {
  const [showCompanies, setShowCompanies] = useState(false);
  const st = s.enabled
    ? STATUS[s.state?.lastStatus] || { tone: 'muted', text: 'Not run yet' }
    : s.unofficial ? { tone: 'muted', text: 'Turned off' } : STATUS.disabled;
  const partial = s.state?.lastStatus === 'ok' && s.state?.lastError;

  return (
    <article className="source-card">
      <header className="source-head">
        <div>
          <h3>
            <a href={s.website} target="_blank" rel="noopener">{s.name}</a>
          </h3>
          <div className="badges">
            <span className="badge badge-plain">{s.type}</span>
            {s.unofficial && <span className="badge badge-warn" title="No public API; the site's terms forbid scraping. Logged-out, low-volume, personal use.">Unofficial · at your own risk</span>}
            {s.markets.map((m) => <span key={m} className="badge badge-plain">{MARKET_LABEL[m]}</span>)}
          </div>
        </div>
        <span className={`pill pill-${partial ? 'warn' : st.tone}`}>{partial ? 'Partial' : st.text}</span>
      </header>

      <dl className="source-stats">
        <div><dt>Jobs now</dt><dd>{s.jobCount}</dd></div>
        <div><dt>Last fetch</dt><dd>{s.state?.lastSuccessAt ? timeAgo(s.state.lastSuccessAt) : '—'}</dd></div>
        <div><dt>Fetched / kept / new</dt><dd>{s.state?.lastStatus === 'ok' || s.state?.lastSuccessAt ? `${s.state.lastFetched} / ${s.state.lastKept} / ${s.state.lastNew}` : '—'}</dd></div>
        <div><dt>Interval</dt><dd>every {s.minIntervalMinutes >= 60 ? `${s.minIntervalMinutes / 60}h` : `${s.minIntervalMinutes}m`}</dd></div>
      </dl>

      {s.state?.lastError && <p className={`source-error ${partial ? 'warn' : ''}`}>{s.state.lastError}</p>}

      <p className="small">{s.terms}</p>
      <p className="small muted">
        Endpoint: <code>{s.endpoint.split('\n')[0]}</code>
        {s.endpoint.includes('\n') && ` (+${s.endpoint.split('\n').length - 1} more)`}
        {s.docs && <> · <a href={s.docs} target="_blank" rel="noopener">API docs</a></>}
        {s.usesKeywords && <> · uses your search keywords</>}
      </p>

      {s.requiresKey && !s.enabled && s.setupHint && <p className="small key-hint">{s.setupHint}</p>}

      {s.requiresKey && !s.enabled && !s.setupHint && (
        <p className="small key-hint">
          Add {s.envKeys.map((k, i) => <span key={k}>{i > 0 && ' and '}<code>{k}</code></span>)} to <code>j-hunter-be/.env</code> and restart.{' '}
          {s.signup && <a href={s.signup} target="_blank" rel="noopener">Get a free key</a>}
        </p>
      )}

      {s.companies && (
        <div className="small">
          <button className="link-btn" onClick={() => setShowCompanies((v) => !v)}>
            {showCompanies ? 'Hide' : 'Show'} {s.companies.length} {s.companies.length === 1 ? 'company' : 'companies'}
          </button>
          {' · '}<a href="#companies">Add or remove</a>
          {showCompanies && (
            <div className="company-list">
              {s.companies.map((c) => <span key={c.slug} className="chip">{c.name}</span>)}
            </div>
          )}
        </div>
      )}

      {s.enabled && (
        <footer className="source-foot">
          <button className="btn btn-sm" disabled={running} onClick={() => onFetch(s.key)} title="Fetch now, ignoring the interval">
            <Icon name="refresh" size={13} /> Fetch now
          </button>
        </footer>
      )}
    </article>
  );
}

/** Status of the LinkedIn / Naukri / Indeed / Glassdoor crawler service, when the crawlers are switched on. */
function ScraperBanner({ scraper }) {
  if (!scraper?.enabled) return null;
  if (!scraper.running) {
    return (
      <div className="banner banner-bad" role="status">
        <Icon name="x" size={16} />
        <div>
          <strong>The scraper service isn't running</strong>, so LinkedIn, Naukri, Indeed and Glassdoor can't be fetched.
          Start it in a terminal from the <code>J-hunter</code> folder with <code>.\scraper-service\start.cmd</code> (or{' '}
          <code>start-all.cmd</code> for everything), keep that window open, then press <strong>Refresh</strong>.
        </div>
      </div>
    );
  }
  const paused = Object.entries(scraper.paused || {});
  if (paused.length) {
    return (
      <div className="banner banner-warn" role="status">
        <Icon name="clock" size={16} />
        <div>
          {paused.map(([site, until], i) => (
            <span key={site}>
              {i > 0 && '; '}
              <strong>{scraper.labels?.[site] || site}</strong> is paused until{' '}
              {new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          ))}
          . {paused.length === 1 ? 'It' : 'They'} blocked a request, so the crawler waits instead of retrying. The other sites keep working.
        </div>
      </div>
    );
  }
  return (
    <p className="muted small banner-ok">
      <Icon name="check" size={14} /> Scraper service running{scraper.jobspy ? ` (JobSpy ${scraper.jobspy})` : ''}.
    </p>
  );
}

export default function SourcesPage() {
  const { stats, dataVersion, triggerRefresh } = useStats();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // Bumped when the company list changes, so the cards' company counts reload.
  const [companiesVersion, setCompaniesVersion] = useState(0);
  const running = Boolean(stats?.refresh?.running);

  useEffect(() => {
    listSources().then(setData).catch((e) => setError(e.message));
  }, [dataVersion, running, companiesVersion]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Sources</h1>
          <p className="muted">
            Every site and API J-Hunter reads, with its terms. Auto-refresh: <code>{data?.schedule.cron}</code> ({data?.schedule.timezone}).
            Each source also has its own minimum interval so we stay within its rate limits.
          </p>
        </div>
        <button className="btn btn-primary" disabled={running} onClick={() => triggerRefresh({ force: true })}>
          <Icon name="refresh" size={15} className={running ? 'spin' : ''} /> {running ? 'Refreshing…' : 'Fetch all now'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <div className="loading">Loading…</div>}

      {data && (
        <>
          <ScraperBanner scraper={data.scraper} />
          <h2 className="section-title">Connected ({data.active.filter((s) => s.enabled).length} of {data.active.length})</h2>
          <div className="source-grid">
            {data.active.map((s) => (
              <SourceCard key={s.key} s={s} running={running} onFetch={(key) => triggerRefresh({ sources: [key], force: true })} />
            ))}
          </div>

          <h2 className="section-title" id="companies">Company careers boards</h2>
          <p className="muted small">
            The companies read by the Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee and Workday sources above. These are
            the original postings on each company's own careers page.
          </p>
          <CompanyManager
            running={running}
            reloadKey={dataVersion}
            onChanged={() => setCompaniesVersion((v) => v + 1)}
            onFetch={(key) => triggerRefresh({ sources: [key], force: true })}
          />

          <h2 className="section-title">Not connected</h2>
          <p className="muted small">
            J-Hunter can't read these sites without getting past their protection, which it doesn't do. Save jobs from them
            with the <strong>Save to J-Hunter</strong> browser extension (its button appears on their job pages), or add them
            to the Tracker by hand.
          </p>
          <div className="planned-grid">
            {data.planned.map((p) => (
              <div key={p.key} className="planned-card">
                <a href={p.website} target="_blank" rel="noopener"><strong>{p.name}</strong></a>
                <p className="small muted">{p.note}</p>
              </div>
            ))}
          </div>

          {stats?.recentRuns?.length > 0 && (
            <>
              <h2 className="section-title">Recent refresh runs</h2>
              <div className="table-scroll">
              <table className="runs">
                <thead>
                  <tr><th>#</th><th>Started</th><th>Trigger</th><th>Status</th><th>Jobs kept</th><th>New</th><th>Strong new</th><th>Removed</th><th>Took</th></tr>
                </thead>
                <tbody>
                  {stats.recentRuns.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td>
                      <td>{formatDate(r.startedAt)} {new Date(r.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      <td>{r.trigger}</td>
                      <td><span className={`pill pill-${r.status === 'ok' ? 'good' : r.status === 'running' || r.status === 'skipped' ? 'muted' : r.status === 'partial' ? 'warn' : 'bad'}`}>{r.status}</span></td>
                      <td>{r.totals?.kept ?? '—'}</td>
                      <td>{r.totals?.new ?? '—'}</td>
                      <td>{r.totals?.newHighMatch ?? '—'}</td>
                      <td>{r.totals?.removed ?? '—'}</td>
                      <td>{r.totals?.ms ? `${Math.round(r.totals.ms / 1000)}s` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

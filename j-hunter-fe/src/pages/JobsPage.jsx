import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listJobs, setJobHidden, trackJob } from '@/services/api/jobsApi';
import { listSources } from '@/services/api/sourcesApi';
import { MARKETS } from '@/constants/jobs';
import { useStats } from '@/hooks/useStats';
import { useToast } from '@/hooks/useToast';
import JobCard from '@/features/jobs/JobCard';
import JobDrawer from '@/features/jobs/JobDrawer';
import Icon from '@/components/Icon';

const PAGE_SIZE = 25;

/** Filters live in the URL, so a view can be bookmarked or linked from the alerts menu. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    market: params.get('market') || 'remote_india',
    q: params.get('q') || '',
    min: params.get('min') || '',
    posted: params.get('posted') || '',
    source: params.get('source') || '',
    mode: params.get('mode') || '',
    eligible: params.get('eligible') !== '0',
    new: params.get('new') === '1',
    exp: params.get('exp') || '',
    sal: params.get('sal') || '',
    hidden: params.get('hidden') === '1',
    sort: params.get('sort') || 'score',
    job: params.get('job') || '',
  };
  const update = useCallback(
    (patch) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (k === 'eligible') v ? next.delete(k) : next.set(k, '0');
            else if (v === '' || v === false || v === null || v === undefined) next.delete(k);
            else next.set(k, v === true ? '1' : String(v));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  // Reload key for the list: every filter except the open-job id.
  const listParams = new URLSearchParams(params);
  listParams.delete('job');
  return [filters, update, listParams.toString()];
}

export default function JobsPage() {
  const [f, update, key] = useFilters();
  const { stats, dataVersion, markSeen, reload, bump } = useStats();
  const { toast } = useToast();
  const [sources, setSources] = useState([]);
  const [data, setData] = useState({ items: [], total: 0, counts: {}, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState(f.q);
  // The open job lives in the URL (?job=<id>) so a job can be linked/bookmarked.
  const openId = f.job;
  const setOpenId = useCallback((id) => update({ job: id || '' }), [update]);
  const reqId = useRef(0);

  useEffect(() => {
    listSources().then((s) => setSources(s.active.filter((x) => x.enabled))).catch(() => {});
  }, []);

  // keep the box in sync when the URL changes from elsewhere (alerts menu, back button)
  useEffect(() => setSearch(f.q), [f.q]);

  // debounce the search box into the URL
  useEffect(() => {
    const t = setTimeout(() => search !== f.q && update({ q: search }), 350);
    return () => clearTimeout(t);
  }, [search, f.q, update]);

  const query = useCallback(
    (page) => ({
      market: f.market,
      q: f.q,
      minScore: f.min,
      postedWithinDays: f.posted,
      source: f.source,
      workMode: f.mode,
      // Only affects the remote_global bucket (others are always India-eligible), so tab counts stay consistent.
      indiaEligibleOnly: f.eligible ? 1 : '',
      newOnly: f.new ? 1 : '',
      experience: f.exp,
      minSalaryLpa: f.sal,
      onlyHidden: f.hidden ? 1 : '',
      sort: f.sort,
      page,
      limit: PAGE_SIZE,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    listJobs(query(1))
      .then((res) => {
        if (id !== reqId.current) return;
        setData(res);
        setError(null);
      })
      .catch((e) => id === reqId.current && setError(e.message))
      .finally(() => id === reqId.current && setLoading(false));
  }, [query, dataVersion]);

  const loadMore = async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await listJobs(query(data.page + 1));
      if (id === reqId.current) setData((d) => ({ ...res, items: [...d.items, ...res.items] }));
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  };

  const patchItem = (jobId, patch) =>
    setData((d) => ({ ...d, items: d.items.map((j) => (j.id === jobId ? { ...j, ...patch } : j)) }));

  const onTrack = async (job, status) => {
    try {
      const app = await trackJob(job.id, status);
      patchItem(job.id, { application: { id: app.id, status: app.status } });
      toast(status === 'applied' ? `Marked "${job.title}" as applied` : `Saved "${job.title}" to your tracker`, { tone: 'good' });
      reload();
      return app;
    } catch (e) {
      toast(e.message, { tone: 'bad' });
      return null;
    }
  };

  /** opts: { reason, blockCompany?, hideTitleWord? } from the "Not interested because…" menu. */
  const onHide = async (job, opts = {}) => {
    try {
      const res = await setJobHidden(job.id, { hidden: true, ...opts });
      const added = res.added || {};
      const addedRule = Boolean(added.company || added.titleWord);
      if (res.alsoHidden > 0) {
        bump(); // other jobs were hidden too: reload the list
        reload();
      } else {
        setData((d) => ({ ...d, items: d.items.filter((j) => j.id !== job.id), total: d.total - 1 }));
      }
      const more = added.company ? `every job from ${added.company}` : `every job with "${added.titleWord}" in the title`;
      const msg = addedRule
        ? `Hidden "${job.title}" and ${more}${res.alsoHidden ? ` (${res.alsoHidden} more now)` : ''}`
        : `Hidden "${job.title}"`;
      toast(msg, {
        action: {
          label: 'Undo',
          onClick: async () => {
            await setJobHidden(job.id, { hidden: false, ...(addedRule ? { undoRules: added } : {}) });
            if (addedRule) {
              bump();
              reload();
            } else {
              setData((d) => ({ ...d, items: [job, ...d.items], total: d.total + 1 }));
            }
          },
        },
      });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const onUnhide = async (job) => {
    try {
      await setJobHidden(job.id, { hidden: false });
      setData((d) => ({ ...d, items: d.items.filter((j) => j.id !== job.id), total: d.total - 1 }));
      toast(`"${job.title}" is back in the list`, { tone: 'good' });
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const closeDrawer = useCallback(() => setOpenId(null), [setOpenId]);
  const market = MARKETS.find((m) => m.key === f.market) || MARKETS[0];
  const hasFilters = f.q || f.min || f.posted || f.source || f.mode || f.new || f.exp || f.sal || f.hidden;

  return (
    <div className="page">
      <div className="market-tabs" role="tablist">
        {MARKETS.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={f.market === m.key}
            className={`market-tab ${f.market === m.key ? 'active' : ''}`}
            onClick={() => update({ market: m.key, mode: '', job: '' })}
          >
            <span className="market-label">{m.label}</span>
            <span className="market-count">{data.counts?.[m.key] ?? '–'}</span>
            <span className="market-hint">{m.hint}</span>
          </button>
        ))}
      </div>

      <div className="filters">
        <label className="search">
          <Icon name="search" size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, company, skills, city…" />
        </label>
        <select value={f.min} onChange={(e) => update({ min: e.target.value })} aria-label="Minimum match">
          <option value="">Any match</option>
          <option value="40">Match 40+</option>
          <option value="60">Match 60+</option>
          <option value="75">Match 75+</option>
        </select>
        <select value={f.posted} onChange={(e) => update({ posted: e.target.value })} aria-label="Posted within">
          <option value="">Any time</option>
          <option value="1">Last 24 hours</option>
          <option value="3">Last 3 days</option>
          <option value="7">Last 7 days</option>
          <option value="14">Last 14 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <select value={f.exp} onChange={(e) => update({ exp: e.target.value })} aria-label="Experience"
          title="Compares the years a job asks for with the years in your profile (one year either side)">
          <option value="">Any experience</option>
          <option value="fits">Fits my experience</option>
          <option value="fits_stated">Fits (states years)</option>
        </select>
        <select value={f.sal} onChange={(e) => update({ sal: e.target.value })} aria-label="Minimum salary"
          title="Salary converted to INR lakhs per year. Jobs that don't list a salary are left out.">
          <option value="">Any salary</option>
          <option value="5">₹5+ LPA (listed)</option>
          <option value="8">₹8+ LPA (listed)</option>
          <option value="12">₹12+ LPA (listed)</option>
          <option value="18">₹18+ LPA (listed)</option>
          <option value="25">₹25+ LPA (listed)</option>
          <option value="40">₹40+ LPA (listed)</option>
        </select>
        <select value={f.source} onChange={(e) => update({ source: e.target.value })} aria-label="Source">
          <option value="">All sources</option>
          {sources.filter((s) => s.markets.includes(f.market)).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          <option value="import">Saved from browser</option>
        </select>
        {f.market === 'india_office' && (
          <select value={f.mode} onChange={(e) => update({ mode: e.target.value })} aria-label="Work mode">
            <option value="">On-site + hybrid</option>
            <option value="onsite">On-site only</option>
            <option value="hybrid">Hybrid only</option>
          </select>
        )}
        <select value={f.sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
          <option value="score">Best match</option>
          <option value="date">Newest posted</option>
          <option value="new">Recently found</option>
        </select>
        {f.market === 'remote_global' && (
          <label className="toggle" title="Hide remote jobs restricted to other countries (e.g. 'US only')">
            <input type="checkbox" checked={f.eligible} onChange={(e) => update({ eligible: e.target.checked })} />
            Open to India only
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" checked={f.new} onChange={(e) => update({ new: e.target.checked })} />
          New only
        </label>
        <label className="toggle" title="Show the jobs you hid, and the ones your hide lists hid">
          <input type="checkbox" checked={f.hidden} onChange={(e) => update({ hidden: e.target.checked })} />
          Hidden
        </label>
        {hasFilters && (
          <button className="link-btn" onClick={() => { setSearch(''); update({ q: '', min: '', posted: '', source: '', mode: '', new: false, exp: '', sal: '', hidden: false }); }}>
            Clear
          </button>
        )}
      </div>

      <div className="list-meta">
        <span>
          <strong>{data.total}</strong> {f.hidden ? 'hidden' : ''} {data.total === 1 ? 'job' : 'jobs'} in {market.label}
          {loading && <span className="muted"> · loading…</span>}
        </span>
        {stats?.newSinceVisit > 0 && (
          <span className="muted">
            {stats.newSinceVisit} new since your last visit ·{' '}
            <button className="link-btn" onClick={markSeen}>Mark all seen</button>
          </span>
        )}
      </div>

      {error && <p className="error">Could not load jobs: {error}</p>}

      <div className="job-list">
        {data.items.map((job) => (
          <JobCard key={job.id} job={job} onOpen={(j) => setOpenId(j.id)} onTrack={onTrack} onHide={onHide} onUnhide={onUnhide} />
        ))}
      </div>

      {!loading && !error && data.items.length === 0 && (
        <div className="empty">
          {stats?.total === 0 ? (
            <>
              <h3>No jobs yet</h3>
              <p>The first refresh runs automatically when the server starts. You can also press <strong>Refresh</strong> above.</p>
            </>
          ) : (
            <>
              <h3>Nothing matches these filters</h3>
              <p>Try a lower match score, a longer time range, or clearing the search.</p>
            </>
          )}
        </div>
      )}

      {data.page < data.pages && (
        <div className="load-more">
          <button className="btn" onClick={loadMore} disabled={loading}>
            Load more ({data.total - data.items.length} left)
          </button>
        </div>
      )}

      {openId && <JobDrawer jobId={openId} onClose={closeDrawer} onTrack={onTrack} onHide={onHide} />}
    </div>
  );
}

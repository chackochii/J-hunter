import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listJobs, setJobHidden, trackJob } from '@/services/api/jobsApi';
import { listSources } from '@/services/api/sourcesApi';
import { getProfile, saveProfile } from '@/services/api/profileApi';
import { MARKETS } from '@/constants/jobs';
import { useStats } from '@/hooks/useStats';
import { useToast } from '@/hooks/useToast';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import JobCard from '@/features/jobs/JobCard';
import JobDrawer from '@/features/jobs/JobDrawer';
import CvMatchCard from '@/features/profile/CvMatchCard';
import ResumeImport from '@/features/profile/ResumeImport';
import Modal from '@/components/Modal';
import Icon from '@/components/Icon';

const PAGE_SIZE = 24; // a full grid of 2 or 3 columns

/** Filters live in the URL, so a view can be bookmarked or linked from the alerts menu. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    market: params.get('market') || 'remote_india',
    q: params.get('q') || '',
    loc: params.get('loc') || '',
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

/** Text typed into a box, written to the URL a moment after typing stops (or at once with `flush`). */
function useDebouncedParam(value, write, ms = 350) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    const t = setTimeout(() => draft !== value && write(draft), ms);
    return () => clearTimeout(t);
  }, [draft, value, write, ms]);
  return [draft, setDraft];
}

const firstName = (name = '') => name.trim().split(/\s+/)[0] || '';

export default function JobsPage() {
  const [f, update, key] = useFilters();
  const { stats, dataVersion, markSeen, reload, bump } = useStats();
  const { toast } = useToast();
  const [sources, setSources] = useState([]);
  const [profile, setProfile] = useState(null);
  const [data, setData] = useState({ items: [], total: 0, counts: {}, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false); // the filters sheet, below 1100 px
  const [cvFile, setCvFile] = useState(null); // a CV dropped on the CV card, being read
  const reqId = useRef(0);
  const phone = useMediaQuery('(max-width: 720px)'); // short bucket names in the narrow "Where" box

  const [search, setSearch] = useDebouncedParam(f.q, useCallback((v) => update({ q: v }), [update]));
  const [loc, setLoc] = useDebouncedParam(f.loc, useCallback((v) => update({ loc: v }), [update]));
  const [sal, setSal] = useDebouncedParam(f.sal || '0', useCallback((v) => update({ sal: v === '0' ? '' : v }), [update]), 400);

  // The open job lives in the URL (?job=<id>) so a job can be linked/bookmarked.
  const openId = f.job;
  const setOpenId = useCallback((id) => update({ job: id || '' }), [update]);
  const closeDrawer = useCallback(() => setOpenId(null), [setOpenId]);

  useEffect(() => {
    listSources().then((s) => setSources(s.active.filter((x) => x.enabled))).catch(() => {});
  }, []);
  useEffect(() => {
    getProfile().then(setProfile).catch(() => {});
  }, [dataVersion]);

  const query = useCallback(
    (page) => ({
      market: f.market,
      q: f.q,
      loc: f.loc,
      minScore: f.min,
      postedWithinDays: f.posted,
      source: f.source,
      workMode: f.mode,
      // Only affects the remote_global bucket (others are always India-eligible), so the counts stay consistent.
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

  /** Suggestions taken from the CV: saved to the profile at once, which re-scores every job. */
  const applyCv = async (patch) => {
    setCvFile(null);
    if (!profile || !Object.keys(patch).length) return;
    try {
      const res = await saveProfile({ ...profile, ...patch });
      setProfile(res.profile);
      toast(`Profile updated from your CV. Re-scored ${res.rescored} jobs.`, { tone: 'good' });
      bump();
      reload();
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };

  const submitSearch = (e) => {
    e.preventDefault();
    update({ q: search, loc });
  };

  const clearAll = () => {
    setSearch('');
    setLoc('');
    setSal('0');
    update({ q: '', loc: '', min: '', posted: '', source: '', mode: '', new: false, exp: '', sal: '', hidden: false });
  };

  const market = MARKETS.find((m) => m.key === f.market) || MARKETS[0];
  const filterCount = [f.min, f.posted, f.source, f.mode, f.new, f.sal, f.hidden].filter(Boolean).length;
  const hasFilters = Boolean(f.q || f.loc || f.exp || filterCount);
  const tracked = stats?.applications ? Object.values(stats.applications).reduce((a, b) => a + b, 0) : 0;
  const name = firstName(profile?.name);
  const salNum = Number(sal) || 0;

  return (
    <div className="page jobs-page">
      <section className="welcome">
        <h1>Welcome back{name ? `, ${name}` : ''}</h1>
        <p className="welcome-stats">
          <span>{stats?.newSinceVisit ?? '–'} new job matches since your last visit</span>
          <span>{stats?.newHighMatch ?? '–'} strong matches (≥ {stats?.alertMinScore ?? 60})</span>
          <span>{tracked} in your tracker</span>
          {stats?.reminders > 0 && <span>{stats.reminders} reminders due</span>}
          {stats?.newSinceVisit > 0 && <button type="button" className="link-btn" onClick={markSeen}>Mark all seen</button>}
        </p>
      </section>

      <form className="search-card" onSubmit={submitSearch} role="search">
        <label className="sfield">
          <span>Job title / keywords</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Node.js, React developer" enterKeyHint="search" />
        </label>
        <label className="sfield">
          <span>Location</span>
          <input value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="e.g. Pune, Bengaluru, Remote" enterKeyHint="search" />
        </label>
        <label className="sfield">
          <span>Experience</span>
          <select value={f.exp} onChange={(e) => update({ exp: e.target.value })}
            title="Compares the years a job asks for with the years in your profile (one year either side)">
            <option value="">Any experience</option>
            <option value="fits">Fits my experience</option>
            <option value="fits_stated">Fits (states years)</option>
          </select>
        </label>
        <label className="sfield">
          <span>Where</span>
          <select value={f.market} onChange={(e) => update({ market: e.target.value, mode: '', job: '' })}>
            {MARKETS.map((m) => (
              <option key={m.key} value={m.key}>{phone ? m.short : m.label} ({data.counts?.[m.key] ?? '–'})</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary search-btn" type="submit">
          <Icon name="search" size={17} /> Search
        </button>
      </form>

      <div className="jobs-layout">
        <aside className="jobs-side">
          <CvMatchCard onFile={setCvFile} />

          {/* A card in the left column on wide screens; a sheet from the bottom below 1100 px. */}
          <div className={`filter-panel ${filtersOpen ? 'open' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && setFiltersOpen(false)}>
            <div className="filter-sheet card" role="group" aria-label="Filters">
              <div className="filter-head">
                <h2>Filters</h2>
                {hasFilters && <button type="button" className="link-btn" onClick={clearAll}>Clear all</button>}
                <button type="button" className="icon-btn sheet-close" onClick={() => setFiltersOpen(false)} aria-label="Close filters"><Icon name="x" size={20} /></button>
              </div>
              <div className="filter-fields">
                <label className="ffield">
                  <span>Match score</span>
                  <select value={f.min} onChange={(e) => update({ min: e.target.value })}>
                    <option value="">Any match</option>
                    <option value="40">40 or more</option>
                    <option value="60">60 or more</option>
                    <option value="75">75 or more (strong)</option>
                  </select>
                </label>
                <label className="ffield">
                  <span>Posted</span>
                  <select value={f.posted} onChange={(e) => update({ posted: e.target.value })}>
                    <option value="">Any time</option>
                    <option value="1">Last 24 hours</option>
                    <option value="3">Last 3 days</option>
                    <option value="7">Last 7 days</option>
                    <option value="14">Last 14 days</option>
                    <option value="30">Last 30 days</option>
                  </select>
                </label>
                <label className="ffield">
                  <span className="ffield-row">
                    Minimum salary
                    <strong>{salNum ? `₹${salNum}+ LPA` : 'Any'}</strong>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="60"
                    step="2"
                    value={salNum}
                    onChange={(e) => setSal(e.target.value)}
                    style={{ '--fill': `${(salNum / 60) * 100}%` }}
                    aria-label="Minimum salary in lakhs per year"
                  />
                  <span className="ffield-scale"><span>Any</span><span>₹30L</span><span>₹60L</span></span>
                  {salNum > 0 && <small className="muted">Only jobs that list a salary.</small>}
                </label>
                <label className="ffield">
                  <span>Source</span>
                  <select value={f.source} onChange={(e) => update({ source: e.target.value })}>
                    <option value="">All sources</option>
                    {sources.filter((s) => s.markets.includes(f.market)).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                    <option value="import">Saved from browser</option>
                  </select>
                </label>
                {f.market === 'india_office' && (
                  <label className="ffield">
                    <span>Work schedule</span>
                    <select value={f.mode} onChange={(e) => update({ mode: e.target.value })}>
                      <option value="">On-site + hybrid</option>
                      <option value="onsite">On-site only</option>
                      <option value="hybrid">Hybrid only</option>
                    </select>
                  </label>
                )}
                <div className="ffield">
                  <span>Show</span>
                  <div className="toggles">
                    <label className="toggle">
                      <input type="checkbox" checked={f.new} onChange={(e) => update({ new: e.target.checked })} />
                      New only
                    </label>
                    {f.market === 'remote_global' && (
                      <label className="toggle" title="Hide remote jobs restricted to other countries (e.g. 'US only')">
                        <input type="checkbox" checked={f.eligible} onChange={(e) => update({ eligible: e.target.checked })} />
                        Open to India only
                      </label>
                    )}
                    <label className="toggle" title="Show the jobs you hid, and the ones your hide lists hid">
                      <input type="checkbox" checked={f.hidden} onChange={(e) => update({ hidden: e.target.checked })} />
                      Hidden jobs
                    </label>
                  </div>
                </div>
              </div>
              <div className="sheet-foot">
                <button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>
                  Show {data.total} {data.total === 1 ? 'job' : 'jobs'}
                </button>
              </div>
            </div>
          </div>
        </aside>

        <section className="jobs-main" aria-label="Jobs">
          <div className="list-meta">
            <span className="list-count">
              <strong>{data.total}</strong> {f.hidden ? 'hidden ' : ''}{data.total === 1 ? 'job' : 'jobs'} · {market.label}
              {loading && <span className="muted"> · loading…</span>}
            </span>
            <span className="spacer" />
            <button type="button" className="btn btn-sm filter-open" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
              <Icon name="sliders" size={15} /> Filters
              {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
            </button>
            <select className="sort-select" value={f.sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
              <option value="score">Best match</option>
              <option value="date">Newest posted</option>
              <option value="new">Recently found</option>
            </select>
          </div>

          {error && <p className="error">Could not load jobs: {error}</p>}

          <div className="job-grid">
            {data.items.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                selected={job.id === openId}
                onOpen={(j) => setOpenId(j.id)}
                onTrack={onTrack}
                onHide={onHide}
                onUnhide={onUnhide}
              />
            ))}
          </div>

          {!loading && !error && data.items.length === 0 && (
            <div className="empty">
              {stats?.total === 0 ? (
                <>
                  <h3>No jobs yet</h3>
                  <p>The first refresh runs automatically when the server starts. You can also press refresh at the top.</p>
                </>
              ) : (
                <>
                  <h3>Nothing matches these filters</h3>
                  <p>Try a lower match score, a longer time range, or clearing the search.</p>
                  {hasFilters && <button type="button" className="btn" onClick={clearAll}>Clear all filters</button>}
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
        </section>
      </div>

      {openId && <JobDrawer jobId={openId} onClose={closeDrawer} onTrack={onTrack} onHide={onHide} />}

      {cvFile && profile && (
        <Modal title="Match jobs to your CV" onClose={() => setCvFile(null)}>
          <ResumeImport
            bare
            profile={profile}
            initialFile={cvFile}
            applyLabel="Add to my profile and re-score"
            onApply={applyCv}
            onDiscard={() => setCvFile(null)}
          />
        </Modal>
      )}
    </div>
  );
}

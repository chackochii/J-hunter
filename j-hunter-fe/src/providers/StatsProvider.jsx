// Polls /api/stats and shares the result through StatsContext (read it with useStats()).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { markSeen as markSeenApi } from '@/services/api/profileApi';
import { startRefresh } from '@/services/api/refreshApi';
import { getStats } from '@/services/api/statsApi';
import { StatsContext } from '@/hooks/useStats';
import { useToast } from '@/hooks/useToast';

/**
 * Polls /api/stats: refresh progress, "new since last visit" counters and alerts.
 * When a refresh run finishes it bumps `dataVersion` so pages reload, shows a toast and —
 * if the user allowed it — a desktop notification for new strong matches.
 */

const notificationsOn = () => typeof Notification !== 'undefined' && Notification.permission === 'granted';

export function StatsProvider({ children }) {
  const { toast } = useToast();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [dataVersion, setDataVersion] = useState(0);
  const lastRunId = useRef(undefined);

  const load = useCallback(async () => {
    try {
      const s = await getStats();
      setStats(s);
      setError(null);
      const runId = s.lastRun?.id ?? null;
      if (lastRunId.current !== undefined && runId !== null && runId !== lastRunId.current) {
        setDataVersion((v) => v + 1);
        const t = s.lastRun.totals || {};
        const st = s.lastRun.status;
        const msg =
          st === 'error'
            ? 'Refresh failed. See the Sources page for details.'
            : st === 'skipped'
              ? 'All sources were fetched recently, so nothing was due. Use Sources → Fetch now to force one.'
              : `Refresh done: ${t.new ?? 0} new jobs, ${t.newHighMatch ?? 0} strong matches${st === 'partial' ? ' (some sources failed)' : ''}.`;
        toast(msg, { tone: st === 'error' ? 'bad' : st === 'skipped' ? 'info' : 'good', duration: 7000 });
        if (t.newHighMatch > 0 && notificationsOn() && document.visibilityState !== 'visible') {
          new Notification('J-Hunter', {
            body: `${t.newHighMatch} new job${t.newHighMatch === 1 ? '' : 's'} matching ${s.alertMinScore}%+ of your profile`,
            icon: '/favicon.svg',
          });
        }
      }
      lastRunId.current = runId;
    } catch (e) {
      setError(e.message);
    }
  }, [toast]);

  const running = Boolean(stats?.refresh?.running);
  useEffect(() => {
    load();
    const timer = setInterval(load, running ? 2500 : 60_000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load, running]);

  const triggerRefresh = useCallback(
    async (opts = {}) => {
      try {
        const r = await startRefresh(opts);
        if (r.started) toast(opts.sources ? `Fetching ${opts.sources.join(', ')}…` : 'Refreshing job sources…');
      } catch (e) {
        if (e.status === 409) toast('A refresh is already running.');
        else toast(e.message, { tone: 'bad' });
      }
      await load();
    },
    [load, toast],
  );

  const markSeen = useCallback(async () => {
    await markSeenApi();
    await load();
    setDataVersion((v) => v + 1);
  }, [load]);

  const value = useMemo(
    () => ({ stats, error, dataVersion, reload: load, triggerRefresh, markSeen, bump: () => setDataVersion((v) => v + 1) }),
    [stats, error, dataVersion, load, triggerRefresh, markSeen],
  );
  return <StatsContext.Provider value={value}>{children}</StatsContext.Provider>;
}


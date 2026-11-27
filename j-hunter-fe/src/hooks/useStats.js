// Header counters, refresh progress and alerts, provided by <StatsProvider>
// (src/providers/StatsProvider.jsx). Returns
//   { stats, error, dataVersion, reload, triggerRefresh, markSeen, bump }.

import { createContext, useContext } from 'react';

export const StatsContext = createContext(null);

export const useStats = () => useContext(StatsContext);

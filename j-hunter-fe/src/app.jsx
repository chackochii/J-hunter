// Root application component: app-wide providers + router.
//
// ToastProvider: transient messages. StatsProvider: polls /api/stats for the
// header counters, refresh progress and alerts, and bumps `dataVersion` when a
// refresh finishes so pages reload.

import { RouterProvider } from 'react-router-dom';
import { ToastProvider } from '@/providers/ToastProvider';
import { StatsProvider } from '@/providers/StatsProvider';
import { router } from '@/routes';

export default function App() {
  return (
    <ToastProvider>
      <StatsProvider>
        <RouterProvider router={router} />
      </StatsProvider>
    </ToastProvider>
  );
}

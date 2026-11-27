// App routes, all inside the shared layout (header + main). There is no
// sign-in yet: J-Hunter is a single-user app meant to run on your own machine.

import AppLayout from '@/layouts/appLayout';
import JobsPage from '@/pages/JobsPage';
import TrackerPage from '@/pages/TrackerPage';
import SourcesPage from '@/pages/SourcesPage';
import ProfilePage from '@/pages/ProfilePage';
import NotFoundPage from '@/pages/NotFoundPage';

export const appRoutes = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <JobsPage /> }, // the three job buckets, filters, job drawer (?job=<id>)
      { path: '/tracker', element: <TrackerPage /> }, // Kanban application tracker
      { path: '/sources', element: <SourcesPage /> }, // job boards / APIs and their status
      { path: '/profile', element: <ProfilePage /> }, // skills and preferences for match scoring
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

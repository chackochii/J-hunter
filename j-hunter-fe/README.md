# j-hunter-fe

The J-Hunter frontend: job buckets with match scores, the job drawer, the Kanban application tracker, the Sources page and the
profile editor. It talks to [j-hunter-be](../j-hunter-be). Feature overview is in the [root README](../README.md).

**Stack:** React 19 (JavaScript, no TypeScript) · Vite 8 · React Router 7 · axios · plain CSS

## Run

```bash
npm install
npm run dev        # http://localhost:5173 — /api is proxied to j-hunter-be on http://localhost:5000
```

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |

`VITE_API_BASE_URL` (see `.env.example`) is `/api` by default. Set it to the backend's URL for a deployed build.
`VITE_API_PROXY` changes the dev proxy target if the backend is not on port 5000.

## Folder structure

```
src/
├─ main.jsx                  mounts <App />
├─ app.jsx                   ToastProvider → StatsProvider → RouterProvider
├─ routes/                   index.jsx (router) · appRoutes.jsx (route table)
├─ layouts/appLayout/        header + <Outlet />
├─ pages/                    JobsPage · TrackerPage · SourcesPage · ProfilePage · NotFoundPage
├─ features/jobs/            JobCard, JobDrawer (job-specific building blocks)
├─ components/               Header, Icon, Modal, ScoreRing, TagInput (generic, one folder each with index.jsx)
├─ providers/                StatsProvider (polls /api/stats, refresh progress, alerts) · ToastProvider
├─ hooks/                    useStats, useToast (read the providers' context)
├─ services/api/             client.js (axios + envelope helpers) and one module per resource
├─ constants/jobs.js         buckets, tracker statuses, work modes (keys match the backend)
├─ utils/format.js           relative times, dates, salaries, score tones, eligibility badges
├─ index.css                 design tokens (light + dark), imports styles/app.css
└─ styles/app.css            component and page styles
```

## Conventions

- `@/` resolves to `src/` (see `vite.config.js` and `jsconfig.json`).
- Components never call axios. Use the modules in `src/services/api/`: they unwrap the API's `{ success, data }` envelope and
  turn failures into an `Error` with a readable `message` and a `status`.
- Paged lists come back from `unwrapList` as `{ items, total, page, pageSize, …extra }`.
- Run `npm run lint` and `npm run build` before finishing a change.

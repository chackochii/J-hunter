# j-hunter-be

The J-Hunter backend: aggregates jobs from 17 sources (including the LinkedIn, Naukri, Indeed and Glassdoor crawlers
through [scraper-service](../scraper-service)), classifies and scores them, and serves the API used by
[j-hunter-fe](../j-hunter-fe). Feature overview, configuration and the full API table are in the [root README](../README.md).

**Stack:** Node.js 20+ (ES modules) · Express 5 · PostgreSQL · Sequelize 6 · node-cron

## Run

```bash
npm install
copy .env.example .env      # then set DB_PASSWORD
npm run dev                 # http://localhost:5000, restarts on change
```

| Script | What it does |
|---|---|
| `npm run dev` | API with `node --watch` |
| `npm start` | API |
| `npm run refresh [-- --force] [-- <source keys…>]` | One-off refresh from the terminal |

## Folder structure

```
j-hunter-be/
├─ server.js                 boot: connect DB, listen, start the scheduler, graceful shutdown
├─ app.js                    helmet, CORS, JSON, request log, /health, /api routes, 404, error handler
├─ config/
│  ├─ env.js                 reads .env into one `config` object
│  ├─ db.js                  Sequelize instance + connectDB() (creates the database and tables if missing)
│  ├─ companies.js           Greenhouse / Lever / Ashby company boards
│  └─ defaultProfile.js      starting profile (skills, titles, keywords)
├─ models/index.js           imports every module's model, wires associations, exports `db`
├─ modules/
│  ├─ job/                   jobs: list + filters, detail, hide, track; classify.js (buckets), scoring.js (match score)
│  ├─ application/           the application tracker
│  ├─ profile/               the single-row profile
│  ├─ source/                Sources page + connectors/ (one file per family of sources, registry in index.js;
│  │                         scraper.js = LinkedIn/Naukri/Indeed/Glassdoor via scraper-service)
│  ├─ refresh/               aggregatorService (the refresh pipeline), schedulerService (cron), fetch-run history
│  └─ stats/                 header counters and alerts
├─ routes/                   <module>Routes.js, mounted under /api in routes/index.js
├─ middleware/errorHandler.js
├─ utils/                    apiResponse, asyncHandler, httpError, logger, http (fetch + retry), text (sanitise), async
└─ scripts/refresh.js
```

Each module has the same three layers:

| Layer | Does | Doesn't |
|---|---|---|
| `controller/` | Reads `req`, calls a service, sends `successResponse(res, { data, …meta })` | Query the database |
| `service/` | Business logic and queries; throws `httpError(status, message)` for client errors | Touch `req` / `res` |
| `model/` | `export default (sequelize, DataTypes) => Model`, plus `Model.associate(db)` | — |

## Conventions

- **Responses:** `{ success: true, data, …meta }` or `{ success: false, message, errors? }`. Only `middleware/errorHandler.js`
  and `utils/apiResponse.js` write error bodies; unexpected errors are logged and returned as a generic 500.
- **Models:** add the file under `modules/<name>/model/` and register it in `models/index.js`. Tables are created with
  `sequelize.sync()` at start-up (no migrations yet, see NEXT_PHASE.md), so changing an existing column needs a manual
  `ALTER TABLE` for now.
- **New source:** add an object with `key`, `name`, `fetch({ keywords, profile })` (returning raw jobs) and its terms to a file in
  `modules/source/connectors/`, then list it in `connectors/index.js`. Order in that list is the de-duplication priority.
- **New module:** `modules/<name>/{controller,service,model}`, a `routes/<name>Routes.js`, and one line in `routes/index.js`.

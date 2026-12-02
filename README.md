<img src="j-hunter-fe/public/favicon.svg" alt="J-Hunter" width="72" />

# J-Hunter

A personal job-hunting app for a **MERN + Python/FastAPI developer (3 yrs)**. It collects developer jobs from 23 sources
(job boards, APIs, crawlers for LinkedIn, Naukri, Indeed and Glassdoor, and 54 company careers pages), sorts them into
three buckets, scores each one against your skills, and tracks your applications from "saved" to "offer".

The project has two apps, an optional crawler service and an optional browser extension, following the same layout as
the Prestige project:

| Folder | What it is | Stack | Dev URL |
|---|---|---|---|
| **[j-hunter-be/](j-hunter-be/)** | Backend API, aggregator and scheduler | Node.js 20+ · Express 5 · PostgreSQL · Sequelize · node-cron | http://localhost:5000 |
| **[j-hunter-fe/](j-hunter-fe/)** | Frontend single-page app | React 19 · Vite 8 · React Router 7 · axios | http://localhost:5173 |
| **[scraper-service/](scraper-service/)** | Crawler for LinkedIn, Naukri, Indeed and Glassdoor (optional) | Python 3.11+ · FastAPI · JobSpy | http://127.0.0.1:5100 |
| **[extension/](extension/)** | "Save to J-Hunter" browser extension (optional) | Chrome / Edge, Manifest V3 | – |

---

## Major features

### 1. Job aggregation from 23 sources
- **Company careers boards:** Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee and Workday boards of **54 companies
  hiring in India** (the original postings). Add your own on the Sources page by pasting a careers-page URL (see 11).
- **Remote job boards (no key needed):** Himalayas, Remotive, Remote OK, We Work Remotely, Jobicy, Arbeitnow and Hacker News
  "Who is hiring?".
- **Crawlers (no key needed, unofficial):** **LinkedIn, Naukri, Indeed and Glassdoor**, read through the local
  [scraper-service](scraper-service/). They run logged-out searches built from your profile's search keywords, at low
  volume. These sites' terms forbid scraping, so this is off until you switch it on (`ENABLE_SCRAPERS=true`).
- **India tech-hiring sites (unofficial, same switch):** **Instahyre, Cutshort and Wellfound**, read by the backend
  itself from their public job pages: only pages their robots.txt allows, logged out, with J-Hunter's own user agent,
  a few pages every 12 h. A block or bot check stops that site until the next run. Wellfound jobs come without a
  description (its job pages are behind a bot check, so they aren't read). **foundit** and **Hirist** can't be read this
  way; save their jobs with the browser extension, whose button now appears on their job pages too.
- **Keyed APIs (free keys, switch on automatically):** Adzuna India, Jooble India and JSearch (Google for Jobs).
- Each source has its own minimum interval (6 h for most, 12 h for Hacker News, SmartRecruiters, Workday, the crawlers
  and the India tech-hiring sites, 24 h for JSearch) to respect the providers' limits.
- Full list, endpoints and terms: **[SOURCES.md](SOURCES.md)**.

### 2. Three job buckets
Every job is classified from its location and eligibility text:

| Bucket | What's in it |
|---|---|
| **Remote · India** | Remote roles based in India or explicitly open to candidates in India |
| **Remote · Outside India** | Remote roles at international companies, flagged *Open to India*, *Region-restricted* or *Region unclear* |
| **India · Work from office** | On-site and hybrid roles in Indian cities |

Non-developer roles (sales, recruiting, design…) and on-site jobs outside India are dropped.

### 3. De-duplication across boards
The same job seen on several boards collapses into one card. Every place it was seen is kept as a "via" link, and the richer
description wins.

### 4. Skill-match score (0–100) with reasons
Every job is scored against your profile, and the card says why ("Matches React, Node.js, MongoDB", "Asks 2–5 yrs — fits your
3 yrs", "Posted this week").

| Part | Points | How |
|---|---|---|
| Skills | 50 | 50 × *evidence* × *coverage*. **Evidence:** your skills the job names. Core skills (★) count 3, ×1.3 when in the title; other skills count 1; 9 points (three core skills) is full evidence. **Coverage:** the share of the job's stack that is on your list. A technology you don't list counts 3 when it's in the title, and 1 (languages, frameworks) or 0.5 (databases, cloud, tools) in the description. Knows aliases (node/nodejs/node.js, mongo/mongoose, fast api…) |
| Role / title | 20 | A preferred title + a core skill in the title = 20; preferred title only = 14; generic "engineer/developer" = 8 |
| Experience | 20 | Parses "3+ years", "2–5 yrs", "minimum 4 years". At or below your years = 20, +1 yr = 16, +2 = 9, more = 0. With no years given, uses title words (Senior / Lead / Staff / Junior / Intern) |
| Freshness | 10 | ≤3 days 10 · ≤7 days 7 · ≤14 days 4 · ≤30 days 2 |
| Bonus / penalty | +5 / −5 max | Preferred city (office jobs) / avoid-keywords (−5 in the title, −2 in the description only) |

So a job that names React, Node.js and MongoDB and nothing else gets the full 50, the same job that also wants Java,
Spring Boot and Kafka gets about two thirds of it, and a Java job that mentions React once gets very little. The job's
details list what it **also asks for**. **React Native** is its own skill and no longer counts as React. A job whose
source gave no description is marked **Scored on title only**, and its coverage is capped at 75%.

### 5. Editable profile, filled from your resume
Skills (core or not), years of experience, preferred titles, search keywords, avoid-keywords, preferred cities, hide lists and
the alert threshold. Saving the profile re-scores every job.

**Fill from your resume:** upload a PDF or DOCX on the Profile page. J-Hunter reads the skills it knows (about 60
technologies), your years of experience (the figure written in the resume, or else the work-history dates added up, with
education left out) and your name, and you tick what to copy into the form. Nothing is saved until you press *Save
profile*, and the file itself isn't stored.

### 6. Search and filters
Free-text search, minimum score, posted within N days, source, on-site/hybrid, "open to India only", "new since last visit", and
sorting by score, date or newest. Also:
- **Experience:** "Fits my experience" compares the years a job asks for ("2–5 yrs") with your years, one year either side.
- **Salary:** "₹8+ LPA" and similar. Listed salaries are converted to INR lakhs per year (approximate exchange rates, hourly
  and monthly pay annualised); jobs that don't list a salary are left out.

Filters and the open job live in the URL, so any view can be bookmarked or shared.

The Jobs page opens with **"Welcome back, <your name>"** and your numbers (new matches since your last visit, strong
matches, jobs in your tracker), then a **search bar** with labelled fields: job title / keywords, location (`loc`,
matched against the job's location only), experience, and where (the three buckets, with counts). Below it, on wide
screens, the left column has **Match jobs to your CV** (drop, click or paste a PDF / DOCX: the skills, years and name it
finds can be added to your profile in one step, which re-scores every job) and the **Filters** card (match score,
posted, a minimum-salary slider, source, work schedule, new / hidden). The jobs are **cards in a grid**: logo, posting
date, hide and save buttons; company (a green check when it is the company's own careers-page posting), title, place,
work mode, years asked, salary; the match score, how many of your skills it names, and **Details**. The card under the
pointer turns dark. Below 1100 px the filters open as a sheet from a **Filters** button, and the CV card stays on the
Profile page.

### 7. Hide with a reason ("not interested because…")
**Hide** asks why: too senior, wrong tech stack, location, company, or something else. "Wrong tech stack" can also hide every
job with a word in the title (it suggests one, e.g. *React Native* or *.NET*), and "Company" every job from that company, now
and after every refresh. Those **hide lists** are on the Profile page. They hide jobs without touching any score, and
removing an entry brings the jobs back. Hiding has **Undo**, and the **Hidden** filter shows what's hidden and why.

### 8. Application tracker (Kanban) with reminders
Saved → Applied → Interview → Offer / Rejected, with drag-and-drop, notes, applied and next-step dates, and a status timeline.
Add jobs you found elsewhere (for example on LinkedIn or Naukri) by hand. A card keeps a snapshot of the job, so it survives job
clean-up.
- **Follow-up reminders:** a week after you apply (`FOLLOW_UP_DAYS`) with no change, the card shows *Follow up due*. Mark it
  *Followed up* (reminds again in a week), snooze it 2 days, or stop reminders for that card.
- **Next steps:** a next-step or interview date that is today or past shows up too.
- Due reminders are listed at the top of the Tracker, counted on the Tracker tab, and included in the bell.

### 9. Auto-refresh and alerts
- A background cron refreshes every 6 hours by default, plus once on start-up. The **Refresh** button and the CLI run one on demand.
- Live progress in the header ("Refreshing… 6/13").
- "New" badges since your last visit, a bell counter for strong matches and due reminders, and optional desktop notifications.

### 10. Sources page
Every site and API with its endpoint, terms, interval, last run, errors and job counts, a **Fetch now** button per source, and the
sites that aren't connected and why. When the crawlers are on, a banner says if the scraper service isn't running or a site is paused.

### 11. Company careers boards you manage
The **Company careers boards** section of the Sources page lists every company J-Hunter reads. Paste a company's
careers-page URL (`boards.greenhouse.io/…`, `jobs.lever.co/…`, `jobs.ashbyhq.com/…`, `jobs.smartrecruiters.com/…`,
`….recruitee.com`, `….wdN.myworkdayjobs.com/…`) and J-Hunter works out the board, checks it live, tells you how many of
its open roles are in India or remote, and saves it. Switch a company off to stop reading it (its jobs are removed at
once; tracked jobs stay), or remove one you added.

### 12. "Save to J-Hunter" browser extension
For jobs you find yourself. On a LinkedIn, Naukri or Indeed job page, click **Save to J-Hunter**: the job is scored like
any other and added to your tracker. The toolbar button does the same on any job page, and lets you correct the title,
company and location first. One job per click, started by you. Setup: **[extension/README.md](extension/README.md)**.

### 13. Light and dark mode
The **sun / moon button in the top bar** switches between light and dark on every page, and the choice is remembered
on that device. **Profile → Appearance** has the three options: *System* (follow the device), *Light*, *Dark*.

### 14. Works on your iPhone
The whole app is laid out for phones, built and checked at 390 px (iPhone 13) and 393 px (iPhone 15), light and dark:
- navigation is a **tab bar at the bottom**; the search hero runs edge to edge with the three buckets as tabs, and
  the quick filters scroll sideways;
- **filters**, the **hide menu** and the tracker's add/edit form open as **sheets from the bottom**;
- a job opens **full screen**, with *Open & apply*, *Save*, *Mark applied* and *Hide* pinned above the home indicator;
- the tracker shows **one stage at a time** (tabs across the top), and each card has a **Move to…** menu, because cards
  can't be dragged on a touch screen;
- tap targets are 40–48 px, form text is 16 px (so Safari doesn't zoom in), and the layout keeps clear of the notch
  and the home indicator.

**To open it on your phone** (same Wi-Fi as this computer): run `npm run dev:phone` in `j-hunter-fe` instead of
`npm run dev`, and open the *Network* address it prints (for example `http://192.168.1.20:5173`) in Safari. Then
*Share → Add to Home Screen* gives it an icon and opens it without Safari's bars. Only do this on a network you trust:
there is no login yet, so anyone on that Wi-Fi who has the address can open it.

The rest of phase 2 (job-alert email import, email digests, AI notes, …) is planned in **[NEXT_PHASE.md](NEXT_PHASE.md)**. The
current to-do list, with fixes and features in a suggested order, is **[pending.md](pending.md)**.

---

## Quick start

**Needs:** Node.js 20+ (22.19+ or 24.5+ on a network that inspects HTTPS, such as a work laptop; see Troubleshooting) and
PostgreSQL 13+.

**Once set up, start everything with one command** from this folder: `.\start-all.cmd` (macOS/Linux: `./start-all.sh`). It
starts the database container if you use one, the crawler (when `ENABLE_SCRAPERS=true`), the backend and the frontend, in that
order, skips anything already running, and opens the app.

```bash
# 1. Backend
cd j-hunter-be
npm install
copy .env.example .env          # macOS/Linux: cp .env.example .env
#    open .env and set DB_PASSWORD (the "jhunter" database is created on first start)
npm run dev                     # API on http://localhost:5000

# 2. Frontend (second terminal)
cd j-hunter-fe
npm install
npm run dev                     # app on http://localhost:5173 (proxies /api to :5000)

# 3. Optional: LinkedIn / Naukri / Indeed / Glassdoor crawler (third terminal, needs Python 3.11+)
#    full steps in "Running the crawler" below
.\scraper-service\start.cmd     # macOS/Linux: ./scraper-service/start.sh  → http://127.0.0.1:5100
#    then in j-hunter-be/.env: ENABLE_SCRAPERS=true and SCRAPER_SERVICE_URL=http://127.0.0.1:5100, and restart the backend
```

Open **http://localhost:5173**. The first refresh starts a few seconds after the backend boots. It takes about 20 seconds, or
a few minutes with the crawlers, which pause between searches on purpose.

**No local PostgreSQL?** Run `docker compose up -d db` from this folder, then in `j-hunter-be/.env` set
`DB_PORT=5433 DB_USER=jhunter DB_PASSWORD=jhunter DB_NAME=jhunter`. If port 5433 is taken, choose another with
`JHUNTER_DB_PORT` (see the comments in `docker-compose.yml`). Or use a hosted database (Neon / Supabase): set
`DATABASE_URL=postgres://…` and `DB_SSL=true`. `start-all` starts a container called `jhunter-db`; set `JHUNTER_DB_CONTAINER`
if yours has another name (for the compose one, `j-hunter-db-1`).

### Scripts

| Where | Command | What it does |
|---|---|---|
| j-hunter-be | `npm run dev` | API with auto-restart on change |
| j-hunter-be | `npm start` | API without watching |
| j-hunter-be | `npm run refresh` | One-off refresh from the terminal (respects source intervals), prints a table |
| j-hunter-be | `npm run refresh -- --force` | Fetch every source now, ignoring intervals |
| j-hunter-be | `npm run refresh -- himalayas lever` | Refresh only the named sources |
| j-hunter-be | `npm test` | Unit tests: scoring, salary conversion, classification, de-duplication, keyword rotation, careers-board URLs, browser import, resume reading, the India-site connectors and robots.txt rules, rate limits |
| j-hunter-be | `npm run backup` | Save your profile, tracker cards and hidden jobs to `j-hunter-be/backups/jhunter-<date>.json` |
| j-hunter-be | `npm run restore -- backups/<file>.json` | Put a backup back (jobs come back with the next refresh) |
| j-hunter-fe | `npm run dev` | Vite dev server |
| j-hunter-fe | `npm run dev:phone` | The same, also reachable from a phone on the same Wi-Fi (prints a *Network* address) |
| j-hunter-fe | `npm run build` / `npm run preview` | Production build into `dist/` / serve that build locally |
| j-hunter-fe | `npm run lint` | ESLint |
| J-hunter (root) | `.\start-all.cmd` · macOS/Linux `./start-all.sh` | Start everything for **development** (database container, crawler, backend, frontend), each in a window |
| J-hunter (root) | `.\start-server.cmd` · macOS/Linux `./start-server.sh` | Run everything as a **server under PM2** (see "Running as a server") |
| J-hunter (root) | `.\stop-server.cmd` · `npm run status` · `npm run logs` · `npm run restart` | Stop, list, follow the logs of, or restart the PM2 processes |
| J-hunter (root) | `.\scraper-service\start.cmd` · macOS/Linux `./scraper-service/start.sh` | Crawler service on http://127.0.0.1:5100 (see below) |
| scraper-service | `.venv\Scripts\python -m unittest` (macOS/Linux `.venv/bin/python`) | Crawler unit tests |

### Running as a server (PM2)

For leaving J-Hunter running in the background (on this computer or a small server), instead of the windows that
`start-all` opens. From the `J-hunter` folder:

```powershell
.\start-server.cmd          # macOS / Linux: ./start-server.sh
```

It checks Node, installs PM2 into this folder (once, nothing global) and any missing packages, starts the database
container (Docker, if you use one), sets up scraper-service's Python environment when `ENABLE_SCRAPERS=true`, builds the
frontend, checks the ports are free, then starts these PM2 processes and waits until they answer:

| PM2 process | What | Address |
|---|---|---|
| `jhunter-scraper` | scraper-service, only when `ENABLE_SCRAPERS=true` (started first: the API refreshes as soon as it starts) | http://127.0.0.1:5100 |
| `jhunter-api` | the backend, in production mode, with its scheduled refreshes | http://localhost:5000 |
| `jhunter-web` | the frontend's production build (`vite preview`), forwarding `/api` to the backend | **http://localhost:4173** |

They keep running after the window closes, PM2 restarts any that crash (with growing pauses), and the logs go to
`J-hunter/logs/`. Run `start-server` again after changing the code: it rebuilds and reloads.

| From the `J-hunter` folder | Does |
|---|---|
| `.\stop-server.cmd` (`./stop-server.sh`, `npm run stop`) | Stop them (the database container keeps running) |
| `npm run status` | List them with memory, restarts and uptime |
| `npm run logs` | Follow their logs (Ctrl+C leaves; they keep running) |
| `npm run restart` | Restart them with the settings they were started with |
| `npm run delete` | Stop them and remove them from PM2 |
| `start-server.cmd --no-build` / `--force` | Skip the frontend build / start even if a port is taken |

**Settings** when starting (environment variables): `JHUNTER_WEB_PORT` (4173), `JHUNTER_API_PORT` (`PORT` in
`j-hunter-be/.env`, else 5000), `SCRAPER_PORT` (5100), `JHUNTER_WEB_HOST=0.0.0.0` to open it to phones on your Wi-Fi
(no login yet: trusted networks only). In PowerShell: `$env:JHUNTER_WEB_PORT=8080; .\start-server.cmd`. Everything
else stays in `j-hunter-be/.env`.

**Busy ports:** the development setup (`start-all`, `npm run dev`) uses the same API port 5000, so stop it first;
start-server says which port is taken instead of starting a process that would crash-loop.

**Start at boot:** on Linux / macOS run `npx pm2 startup` once in this folder and follow the command it prints;
start-server already saves the process list (`pm2 save`). On Windows, PM2 has no boot service of its own: add a Task
Scheduler task *At log on* that runs `start-server.cmd --no-build` from this folder.

### Deploying

The two apps deploy separately. Build the frontend (`npm run build`) and host `j-hunter-fe/dist` on any static host
(`vercel.json` is included for Vercel), with `VITE_API_BASE_URL` pointing at the backend. Run the backend with `npm start` and add the
frontend's origin to `CORS_ORIGIN`.

> **Security:** there is no login yet. Keep it on your own machine, or add auth and HTTPS before deploying anywhere
> (see NEXT_PHASE.md).

---

## Running the crawler (LinkedIn, Naukri, Indeed, Glassdoor)

LinkedIn, Naukri, Indeed and Glassdoor have no public jobs API, so J-Hunter reads them through a small local Python service,
**[scraper-service/](scraper-service/)**. The backend asks it for jobs during each refresh. While it isn't running, those four
sources show an error and every other source keeps working.

> **Unofficial, at your own risk.** These sites' terms forbid scraping. The crawler only runs logged-out searches (your
> accounts are never used), at low volume, for personal use. If a site blocks it, it waits instead of retrying.

### One-time setup

1. Install **Python 3.11 or newer** from [python.org](https://www.python.org/downloads/). On Windows, tick **"Add python.exe
   to PATH"**. Check with `python --version`.
2. In `j-hunter-be/.env`, switch the crawler on:

   ```ini
   ENABLE_SCRAPERS=true
   SCRAPER_SERVICE_URL=http://127.0.0.1:5100
   ```

3. That's all. The first time the service starts, it creates `scraper-service/.venv` and installs its Python packages, which
   takes about a minute. Later starts take a few seconds.

### Start it

Start it **before the backend**, because the backend refreshes every source as soon as it starts. If the backend is already
running, press **Refresh** in the app once the crawler is up.

| From | Command |
|---|---|
| PowerShell, in the `J-hunter` folder | `.\scraper-service\start.cmd` |
| Command Prompt, in the `J-hunter` folder | `scraper-service\start.cmd` |
| Inside the `scraper-service` folder | `.\start.cmd` |
| File Explorer | Double-click `scraper-service\start.cmd` |
| macOS / Linux | `./scraper-service/start.sh` |

Keep the `.\` in front: in Command Prompt, a bare `start.cmd` runs the built-in `start` command instead of the file.

It's ready when the window shows:

```
Uvicorn running on http://127.0.0.1:5100
```

**Keep that window open** while you use J-Hunter. Press **Ctrl+C** or close the window to stop it.

### Check it works

- **http://127.0.0.1:5100/health** shows `"ok": true`, plus any site that is paused.
- **http://127.0.0.1:5100/jobs?site=naukri&q=MERN%20developer** runs one real search and returns jobs in about 20 seconds.
- **http://127.0.0.1:5100/docs** has the interactive API docs.
- In the app, the **Sources** page shows the four *(crawler)* cards with *OK* and job counts after a refresh.

### Every day

The easy way: `.\start-all.cmd` from the `J-hunter` folder (macOS/Linux: `./start-all.sh`) starts everything in the right order.
If your database is in Docker, open Docker Desktop first.

By hand, start the parts in this order, each in its own terminal:

```powershell
# 0. PostgreSQL must be running (the Windows service, or Docker Desktop if your database is in Docker)
.\scraper-service\start.cmd             # 1. crawler (own window, keep it open)
cd j-hunter-be;  npm run dev            # 2. backend
cd j-hunter-fe;  npm run dev            # 3. frontend → open http://localhost:5173
```

### What it does, and how to change it

Each site is crawled **at most every 12 hours**. Each run does 3 searches built from your profile's search keywords (they
rotate, so all of them get searched over time) and 1 remote-only search, all in India, for jobs posted in the last 72 hours,
with 20 results each. LinkedIn skips the remote-only search, because LinkedIn blocked it every time in testing. The settings
are the `SCRAPER_*` variables in [Configuration](#backend-j-hunter-beenv).

- **Only some sites:** `SCRAPER_SITES=naukri,indeed` (any of `linkedin,naukri,indeed,glassdoor`).
- **Switch it off:** `ENABLE_SCRAPERS=false`, then restart the backend.
- **Fetch now** on the Sources page ignores the 12-hour interval. Use it rarely, since crawling often is what gets blocked.

### If something goes wrong

| What you see | What to do |
|---|---|
| *The scraper service isn't running at http://127.0.0.1:5100* on a crawler card | Start the crawler (above), then press **Refresh** |
| `'python' is not recognized` when starting | Install Python 3.11+ and tick "Add python.exe to PATH", then open a new terminal |
| `[Errno 10048]` / address already in use | Port 5100 is taken. Start on another port, `$env:SCRAPER_PORT=5101; .\scraper-service\start.cmd` (Command Prompt: `set SCRAPER_PORT=5101`), and set `SCRAPER_SERVICE_URL=http://127.0.0.1:5101` |
| A site shows *paused* or HTTP 429 | The site blocked a request, so the crawler waits 60 minutes and tries again on the next run (the Sources page shows until when; restarting the crawler doesn't lift it). Don't press *Fetch now* repeatedly |
| LinkedIn jobs without a description | LinkedIn throttles logged-out visitors. The job still has its title, company and link |
| `CERTIFICATE_VERIFY_FAILED` in the crawler window | Usually handled automatically on company networks. See "Company networks" in [scraper-service/README.md](scraper-service/README.md) |
| A site suddenly returns nothing or errors every time | The site changed. Update JobSpy: `scraper-service\.venv\Scripts\python -m pip install -U python-jobspy`, then restart the crawler |

More detail (API, guardrails, the fixes on top of JobSpy) is in **[scraper-service/README.md](scraper-service/README.md)**.

---

## Configuration

### Backend (`j-hunter-be/.env`)

| Variable | Default | Notes |
|---|---|---|
| `DB_HOST` `DB_PORT` `DB_NAME` `DB_USER` `DB_PASSWORD` | localhost / 5432 / jhunter / postgres / – | Or `DATABASE_URL` (+ `DB_SSL=true`) |
| `PORT` | 5000 | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Frontend origin(s), comma-separated |
| `USE_SYSTEM_CA` | true | Also trust the OS's certificates, for networks that inspect HTTPS (needs Node 22.19+ / 24.5+) |
| `REFRESH_CRON` | `0 */6 * * *` | Auto-refresh schedule (Remotive allows ~4 fetches/day) |
| `TIMEZONE` | `Asia/Kolkata` | Timezone for the cron |
| `REFRESH_ON_START` | true | Refresh when the server boots (sources fetched recently are skipped) |
| `JOB_MAX_AGE_DAYS` | 45 | Ignore older aggregator-board postings |
| `JOB_STALE_DAYS` | 10 | Remove jobs a source has stopped listing |
| `FOLLOW_UP_DAYS` | 7 | Tracker: remind you to follow up this many days after applying |
| `RATE_LIMIT_ENABLED` / `RATE_LIMIT_PER_MINUTE` | true / 300 | API rate limits per client address (see "Rate limits" under REST API) |
| `TRUST_PROXY` | – | Set behind a reverse proxy (e.g. `1`) so rate limits count real clients, not the proxy |
| `SALARY_FX_INR` | USD=88, EUR=100, GBP=117… | Approximate exchange rates for the salary filter, e.g. `USD=86,EUR=98` (only the ones you list change) |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | – | Enables Adzuna India |
| `JOOBLE_API_KEY` | – | Enables Jooble India |
| `RAPIDAPI_KEY` / `JSEARCH_MAX_QUERIES` | – / 3 | Enables JSearch (Google for Jobs: LinkedIn, Indeed, Naukri…) |
| `ENABLE_SCRAPERS` / `SCRAPER_SERVICE_URL` | false / – | Enables the LinkedIn, Naukri, Indeed and Glassdoor crawlers through scraper-service, and the Instahyre, Cutshort and Wellfound sources |
| `INDIA_BOARD_SITES` `INDIA_BOARD_INTERVAL_MINUTES` | all three / 720 | Which of instahyre, cutshort, wellfound are read, and how often (never under 360) |
| `SCRAPER_SITES` `SCRAPER_MAX_QUERIES` `SCRAPER_RESULTS_PER_QUERY` `SCRAPER_HOURS_OLD` `SCRAPER_INTERVAL_MINUTES` | all four / 3 / 20 / 72 / 720 | Crawler volume. See [scraper-service/README.md](scraper-service/README.md) |

**Add a company:** paste its careers-page URL into **Sources → Company careers boards**. No restart needed.
(`j-hunter-be/config/companies.js` only holds the built-in list that seeds the `companies` table.)

### Frontend (`j-hunter-fe/.env`)

| Variable | Default | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | Leave as `/api` in development (Vite proxies it). Set to the backend's URL for a deployed build |

---

## How it works

```
cron / Refresh button / CLI
        │
        ▼
refresh/aggregatorService ── runs each source connector (4 at a time, each with its own min interval)
        │          source/connectors/companyBoards.js   Greenhouse · Lever · Ashby          ┐ companies from the
        │          source/connectors/moreBoards.js      SmartRecruiters · Recruitee · Workday ┘ `companies` table
        │          source/connectors/remoteBoards.js    Himalayas · Remotive · RemoteOK · WWR · Jobicy · Arbeitnow · HN
        │          source/connectors/keyedApis.js       Adzuna · Jooble · JSearch
        │          source/connectors/scraper.js         LinkedIn · Naukri · Indeed · Glassdoor ──► scraper-service (JobSpy)
        │          source/connectors/indiaBoards.js     Instahyre · Cutshort · Wellfound (public pages, robots.txt checked)
        ▼
normalizeJob ─ sanitise HTML → keep developer roles only → classify() into a bucket → drop old postings
        ▼
de-duplicate (fingerprint) → score (job/service/scoring.js) → upsert into PostgreSQL (bulkCreate … ON CONFLICT)
        ▼
remove stale jobs → re-score all (freshness changes daily; also fills the experience and LPA columns and applies the
hide lists) → record the run (fetch_runs, source_states)

browser extension ── POST /api/jobs/import ──► the same normalise → classify → score steps, for one job
```

### Database (PostgreSQL)

At start-up the backend first applies any new **migrations** (`j-hunter-be/migrations/NNN-name.js`, recorded in the
`schema_migrations` table), then lets Sequelize create any table that is still missing. A new database gets every table in
its latest shape; an existing one is changed by the migrations. To change the schema, add the column to the model **and** add a
migration (see `config/migrate.js`).

| Table | Purpose |
|---|---|
| `jobs` | One row per de-duplicated job: bucket, work mode, India eligibility, salary (+ `salary_min_lpa`/`salary_max_lpa`), `exp_min`/`exp_max`, description (sanitised HTML + text), score + reasons, `sources` (JSONB list of where it was seen), `hidden` + `hidden_reason` |
| `applications` | Tracker cards (status, notes, dates, `follow_up_at`, timeline), with a snapshot of the job |
| `profile` | Your skills, keywords, titles, cities, hide lists (`blocked_companies`, `hidden_title_words`), alert threshold, last-visit time |
| `companies` | Companies whose careers boards are read: board (`ats`), id on that board (`slug`), name, `enabled`, `built_in` |
| `source_states` | Last status / counts / error per source |
| `fetch_runs` | History of refresh runs |
| `schema_migrations` | Which migrations have run |

### REST API

Every response uses one envelope: `{ success: true, data, …meta }` on success and `{ success: false, message, errors? }` on
failure.

| Method & path | Description |
|---|---|
| `GET /api/jobs` | List. Query: `market`, `q`, `loc` (location only), `minScore`, `workMode`, `source`, `indiaEligibleOnly`, `postedWithinDays`, `newOnly`, `experience=fits\|fits_stated`, `minSalaryLpa`, `onlyHidden`, `sort=score\|date\|new`, `page`, `limit`. Meta: `total`, `page`, `pageSize`, `pages`, `counts` (per bucket), `lastVisitAt` |
| `GET /api/jobs/:id` | Full job including description |
| `PATCH /api/jobs/:id` | Hide: `{ hidden: true, reason, blockCompany?, hideTitleWord? }`. Unhide: `{ hidden: false, undoRules? }`. Returns what was added to the hide lists and how many other jobs it hid |
| `GET /api/jobs/hidden-summary` | Hidden jobs per reason |
| `POST /api/jobs/:id/track` | `{ status }`: create or move its tracker card |
| `POST /api/jobs/import` | One job from the browser extension: `{ title, url, company?, location?, descriptionHtml?, remote?, salaryText?, track? }`. Returns the scored job and its tracker card |
| `GET /api/companies` | The careers boards J-Hunter reads and every company, with its job count |
| `POST /api/companies` | `{ url }` or `{ ats, slug }` (+ `name?`): checks the board live, then adds the company. Returns what the board has now |
| `PATCH /api/companies/:id`, `DELETE /api/companies/:id` | `{ enabled?, name? }` · remove a company you added (built-in ones can only be switched off) |
| `GET/POST /api/applications`, `PATCH/DELETE /api/applications/:id` | Tracker CRUD (`followUpAt` can be set or cleared) |
| `GET /api/applications/reminders` | Due follow-ups and next steps |
| `POST /api/applications/:id/follow-up` | `{ action: 'done' \| 'snooze' \| 'stop', days? }` |
| `GET /api/sources` | Sources, terms, status, counts, planned sources, and the scraper service's status (`scraper`) |
| `POST /api/refresh` | `{ sources?: [...], force?: bool }`: starts a background refresh (202, or 409 if one is running) |
| `GET /api/refresh/status` | Progress of the running refresh |
| `GET /api/stats` | Bucket counts, new-since-visit, alerts, due reminders, recent runs |
| `GET/PUT /api/profile`, `POST /api/profile/seen` | Profile (PUT re-scores all jobs); mark everything as seen |
| `POST /api/profile/resume` | Body = the resume file (PDF, DOCX or text, up to 5 MB). Returns suggested skills, years and name. Saves nothing |
| `GET /health` | 200 when the database answers, 503 otherwise |

#### Rate limits

Every `/api` request counts towards a per-client limit, and the costly ones have lower limits of their own
(`j-hunter-be/middleware/rateLimiter.js`). Over a limit the API answers **429** with
`{ success: false, message: "Too many … Try again in N seconds." }` and `RateLimit` / `Retry-After` headers; the app shows
that message.

| Applies to | Limit per client |
|---|---|
| All `/api` requests | `RATE_LIMIT_PER_MINUTE` (300) a minute |
| `POST /api/refresh` (fetches sources) | 10 per 15 minutes |
| `PUT /api/profile` (re-scores every job) | 30 per 10 minutes |
| `POST /api/profile/resume` | 20 per 10 minutes |
| `POST /api/companies` (checks a careers board live) | 20 per 10 minutes |
| `POST /api/jobs/import` (browser extension) | 120 per 10 minutes |

`/health` isn't limited. Counts are kept in the backend's memory, which suits the single API process PM2 runs. The
limits protect the API and the job sites behind it from runaway clients; they aren't a substitute for a login before
it is put on the internet.

---

## Project structure

```
J-hunter/
├─ README.md · SOURCES.md · NEXT_PHASE.md · pending.md · docker-compose.yml
├─ start-all.cmd · start-all.sh      start everything for development, each part in a window
├─ start-server.cmd · start-server.sh · stop-server.*   run everything as a server under PM2
├─ ecosystem.config.cjs · package.json · scripts/server.mjs   the PM2 processes · PM2 itself · the start/stop logic
├─ extension/                        "Save to J-Hunter" browser extension — see extension/README.md
│
├─ j-hunter-be/                      Express API (ES modules) — see j-hunter-be/README.md
│  ├─ server.js · app.js             boot + graceful shutdown · middleware, /health, /api routes, errors
│  ├─ config/                        env.js, db.js (Sequelize, auto-creates the DB), migrate.js, companies.js, defaultProfile.js
│  ├─ migrations/                    NNN-name.js schema changes, run once at start-up
│  ├─ models/index.js                central model registry + associations
│  ├─ modules/<name>/                controller/ · model/ · service/  (one folder per domain)
│  │    job · application · profile · company · source (+ connectors/) · refresh · stats
│  ├─ routes/                        one router per module, mounted in routes/index.js
│  ├─ middleware/                    errorHandler.js (errors → { success:false, message }) · rateLimiter.js
│  ├─ utils/                         apiResponse, asyncHandler, httpError, logger, http, text, async
│  ├─ scripts/                       refresh.js (CLI refresh) · backup.js · restore.js
│  └─ test/                          node:test unit tests (npm test)
│
├─ scraper-service/                  Python FastAPI + JobSpy crawler — see scraper-service/README.md
│  ├─ app/main.py · normalize.py     /health, /jobs (guardrails) · JobSpy row → J-Hunter raw job
│  ├─ tests/                         unittest tests for normalize.py
│  └─ start.cmd · start.sh           create .venv on first run, start on 127.0.0.1:5100
│
└─ j-hunter-fe/                      React + Vite — see j-hunter-fe/README.md
   └─ src/
      ├─ main.jsx · app.jsx          entry · providers + router
      ├─ routes/ · layouts/          route table · app shell (header + page)
      ├─ pages/                      Jobs · Tracker · Sources · Profile · NotFound
      ├─ features/                   jobs/ (JobCard, JobDrawer, HideMenu) · sources/CompanyManager · profile/ResumeImport
      ├─ components/                 Header, Icon, Modal, ScoreRing, TagInput
      ├─ providers/ · hooks/         StatsProvider, ToastProvider · useStats, useToast
      ├─ services/api/               axios client + one module per resource
      ├─ constants/ · utils/         buckets, statuses · formatting
      └─ index.css · styles/app.css  design tokens (colours, fonts, safe areas) · component styles, phone rules last
```

## Troubleshooting

- **`password authentication failed` / `client password must be a string`**: set `DB_PASSWORD` in `j-hunter-be/.env`.
- **`permission denied to create database`**: create it yourself (`createdb -U postgres jhunter`) or give the user CREATEDB.
- **"Cannot reach the J-Hunter API"** in the app: start the backend (`cd j-hunter-be && npm run dev`).
- **A source shows *Error*** on the Sources page: the message is on its card. Free APIs sometimes rate-limit or change. The other
  sources keep working, and it retries on the next run.
- **LinkedIn / Naukri / Indeed / Glassdoor show an error** (*scraper service isn't running*, *paused*, HTTP 429…): see
  [If something goes wrong](#if-something-goes-wrong) under "Running the crawler".
- **Every source shows *Error: fetch failed*** (the cause is `SELF_SIGNED_CERT_IN_CHAIN`): the network inspects HTTPS and
  Node doesn't trust the company certificate. The backend adds the operating system's certificates at startup
  (`USE_SYSTEM_CA`), which needs Node 22.19+ or 24.5+. On older Node, set `NODE_EXTRA_CA_CERTS` to the company's root
  certificate (a PEM file).
- **`CERTIFICATE_VERIFY_FAILED`** in the scraper-service window: see "Company networks" in scraper-service/README.md.
- **"Refresh" doesn't fetch anything**: sources fetched within their interval are skipped. Use **Sources → Fetch now** to force one.
- **A job you expect is missing**: check the **Hidden** filter on the Jobs page. Your hide lists (Profile page) may match it.
- **Scores changed after an update**: the skills part now measures how much of the job's stack you cover (see "Skill-match
  score"). Add the technologies you can work with to your profile and the jobs that need them score higher.
- **The extension says it can't reach J-Hunter**: start the backend. If it runs on another port, set it under *Settings*
  in the extension's popup.
- **"Couldn't find text in this file" on resume upload**: the PDF is a scan (images of text). Export a text PDF or a DOCX.
- **The backend stops at start-up with a migration error**: the message names the file in `j-hunter-be/migrations/`. Nothing
  is half-applied (each migration runs in a transaction). Fix the cause (often database permissions) and start again.

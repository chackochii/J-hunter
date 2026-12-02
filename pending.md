# J-Hunter: what's pending

The working to-do list: what's left to fix in what's built, and the features worth building next, in a suggested order.
Details and designs for the bigger features are in [NEXT_PHASE.md](NEXT_PHASE.md); this file links to them rather than
repeating them.

*Last updated: 1 Dec 2026 (batch 2 built).* Tick items off (`- [x]`) as you go.

**Effort:** **S** = under half a day · **M** = 1–2 days · **L** = 3 days or more

---

## Where things stand

| Area | Status |
|---|---|
| Backend, frontend, scoring, tracker, auto-refresh, Sources page | ✅ Phase 1 done |
| 10 free sources (company boards + remote boards) | ✅ Working (fixed 27 Nov: company-network certificate issue) |
| Crawlers: LinkedIn, Naukri, Indeed, Glassdoor | ✅ Working. LinkedIn no longer runs the search that got blocked |
| Adzuna, Jooble, JSearch (need API keys) | ⏸ Parked: keys not available |
| Database | ✅ Docker container `jhunter-db` on port 5437, schema changes through migrations |
| Batch 1 (30 Nov): fixes 2.1–2.7, experience + salary filters, reminders, hide reasons, migrations, tests, backup | ✅ Done |
| Batch 2 (1 Dec): scoring accuracy, 3 more careers boards + company manager, resume upload, browser extension | ✅ Done (the extension still needs a try on the live sites, see 2.10) |
| New design + phone layout (1 Dec): modern app look (indigo accent, search hero, quick filters, split view on wide screens), bottom tab bar, sheets, full-screen job view on phones | ✅ Done. Checked in an emulated iPhone 13 / 15 viewport; not yet on a real phone (see 2.12) |
| Instahyre, Cutshort, Wellfound (2 Dec) | ✅ Connected (unofficial, robots.txt checked). foundit and Hirist can't be read; the extension covers them |
| PM2 server setup + API rate limits (2 Dec) | ✅ Done: `start-server.cmd` / `.sh`, tested start → stop → restart; limits on every `/api` request |
| UI refresh (2 Dec): monochrome look, welcome line, labelled search bar, CV card + filters column, job card grid | ✅ Done. Checked at 1440 / 900 / 393 / 390 px, light and dark |
| Login, deployment, email import, digest, AI | ❌ Not started (see below) |

---

## 1. Things only you can do

- [ ] **Review your profile** (Profile page). It still has the default values and no name. Check your skills (and which are
      core ★), years of experience, preferred titles, search keywords, avoid-keywords and cities. Saving re-scores every job,
      and the crawlers search with your *search keywords*, so this directly changes what you get.
- [ ] **Start using the tracker.** It's empty. Save the jobs you like and move them through Applied → Interview → Offer.
      Follow-up reminders now start a week after you mark a job *Applied*.
- [x] **Put the project in git** · *done.* It is a repository now. Original note: so you have history and a backup:
      `git init`, `git add .`, `git commit -m "Phase 1 + crawlers"`. `.env`, `.venv`, `node_modules` and `backups/` are
      git-ignored. Check `git status` doesn't list `j-hunter-be/.env` before the first commit.
- [ ] **Run `npm run backup` now and then** (in `j-hunter-be`). It saves your profile, tracker cards and hidden jobs.
- [ ] **Decide about the local PostgreSQL 17 service.** It still runs on this computer, but its `postgres` password is
      unknown, so J-Hunter uses the `jhunter-db` Docker container instead. Either leave it, or reset its password in
      pgAdmin and point `j-hunter-be/.env` back at port 5432 if you'd rather not depend on Docker Desktop.

---

## 2. Fixes and loose ends in what's built

- [x] **2.1 LinkedIn's remote search got blocked every run** · *done 30 Nov.* LinkedIn now runs only the 3 keyword searches
      (`remoteSearch: false` in `scraper.js`); remote LinkedIn jobs still come in through them.
- [x] **2.2 One command to start everything** · *done 30 Nov.* `start-all.cmd` / `start-all.sh` at the root: database
      container, crawler (when switched on, and waits until it answers), backend, frontend, then opens the app. Skips parts
      that are already running.
- [x] **2.3 Crawler status on the Sources page** · *done 30 Nov.* A banner when the scraper service isn't running or a site
      is paused (and until when). Pauses are kept in `scraper-service/.cache/paused.json`, so a restart doesn't lift them.
- [x] **2.4 `docker-compose.yml` port** · *done 30 Nov.* The port is configurable (`JHUNTER_DB_PORT`, default 5433) and
      bound to this computer only. `start-all` uses `JHUNTER_DB_CONTAINER` (default `jhunter-db`).
- [x] **2.5 Node version in the README** · *done 30 Nov.* States 22.19+ / 24.5+ for networks that inspect HTTPS.
- [ ] **2.6 `start.cmd` name trap** · S (optional). In Command Prompt a bare `start.cmd` runs the built-in `start`. It's
      documented, and `start-all.cmd` avoids it, so this is low priority.
- [x] **2.7 Back up the database** · *done 30 Nov.* `npm run backup` / `npm run restore -- <file>` (JSON: profile, tracker
      cards, hidden jobs; jobs come back with a refresh).
- [ ] **2.8 Keyed sources are untested** · parked. Adzuna, Jooble and JSearch run once a key is added to `j-hunter-be/.env`.
- [ ] **2.9 Check the new screens in the browser** · S. Batch 1's API was tested end to end and the frontend builds and
      lints cleanly, but the new UI (hide menu, filters, reminders, banner, hide lists) hasn't been clicked through yet.
      Report anything that looks off. Batch 2 adds: the company manager (Sources), the resume upload (Profile), and
      "Also asks for" / "Scored on title only" on jobs. Those pages were checked to load with real data; their buttons
      weren't clicked.
- [ ] **2.10 Try the extension on LinkedIn, Naukri and Indeed** · S. Load it ([extension/README.md](extension/README.md))
      and save one job from each site. The import API and the page reader were tested, but against test pages, not the
      live sites, so the three sites' page elements in `extension/extract.js` (`SITES`) may need adjusting. The popup
      lets you correct any field meanwhile.
- [ ] **2.12 Try the new design on your iPhone** · S. `npm run dev:phone` in `j-hunter-fe`, open the *Network* address
      in Safari (README → "Works on your iPhone"). It was checked at 390 and 393 px in a desktop browser's phone
      emulation, which doesn't reproduce everything Safari does (the notch and home-indicator spacing, the keyboard
      pushing sheets up, rubber-band scrolling). Report anything that looks off.
- [ ] **2.13 Try the extension on foundit and Hirist** · S. Its button now appears on their job pages
      (`foundit.in/job/…`, `hirist.tech/j/…`, plus Instahyre, Cutshort and Wellfound). Those address patterns weren't
      checked against the live sites (foundit refuses automated requests), so if no button shows, use the toolbar popup
      and tell me the page address.
- [ ] **2.11 Workable boards** · parked. Its public widget API returned no jobs for every company tried (1 Dec), so there
      is no Workable connector.

---

## 3. Features

### Built in batch 1 (30 Nov)

- [x] **3.3 Experience and salary filters.** Jobs store the parsed experience range and the salary in INR LPA
      (`exp_min/exp_max`, `salary_min_lpa/salary_max_lpa`). Filters: "Fits my experience" (±1 year, or "states years"
      only) and "₹N+ LPA (listed)". Salaries in other currencies use approximate rates (`SALARY_FX_INR`); text salaries
      such as "$57K – $67K" or "₹40L – ₹1Cr" are read too.
- [x] **3.4 Follow-up reminders.** `FOLLOW_UP_DAYS` (7) after *Applied*: "Follow up due" with *Followed up* / *In 2 days* /
      *Stop reminding*. Next-step dates that are due show too. Listed at the top of the Tracker, on the Tracker tab and
      in the bell.
- [x] **3.8 "Not interested because…".** Hide asks for a reason. *Wrong tech stack* can add a title word, and *Company*
      the company, to the **hide lists** on the Profile page, which hide matching jobs now and after every refresh. Undo
      reverses everything. The **Hidden** filter shows what's hidden and why. Hide lists filter; they never change scores
      (the score's bonus/penalty stays within ±5).

### Built in batch 2 (1 Dec)

- [x] **3.0 Scoring accuracy.** Skills = 50 × evidence × coverage: how many of your skills the job names, times the
      share of the job's stack you list (`modules/job/service/skills.js` is the catalogue of ~60 technologies).
      *React Native* is its own skill, and so is every other stack. Jobs with no description are marked *Scored on
      title only*. The ±5 bonus/penalty limit is unchanged. Compared on the 1,239 jobs in the database: jobs scoring
      60+ went from 459 to 420; React Native and mixed-stack jobs fell, clean React/Node matches rose.
      **Still yours to do:** check it against ~50 jobs you'd call good or bad fits, and say where it's off.
- [x] **3.5 "Save to J-Hunter" browser extension.** [extension/](extension/) + `POST /api/jobs/import`. See 2.10.
- [x] **3.6 Resume upload.** Profile → *Fill from your resume* (PDF, DOCX, text). Suggests skills, years and name; you
      choose what to copy. `pdf-parse` and `mammoth` installed without trouble on this network.
- [x] **3.9 More company careers boards.** SmartRecruiters, Recruitee and Workday (12 companies, 211 jobs on the first
      run), and a company manager on the Sources page: paste a careers-page URL to add a company. Workable: see 2.11.

### Next up: these need something from you

- [ ] **3.1 Job-alert email import (Gmail)** · M · [NEXT_PHASE B1](NEXT_PHASE.md#b1-job-alert-email-import-recommended-tos-safe)
      The ToS-safe way to get LinkedIn, Naukri, Indeed, foundit, Instahyre, Cutshort and Hirist jobs.
      **Needs:** (a) a Gmail **app password** (Google account → Security → 2-Step Verification → App passwords) for IMAP,
      or a Google Cloud OAuth client; (b) job alerts set up on those sites with a Gmail filter that labels them
      `J-Hunter`; (c) 2–3 saved sample alert emails per site (Gmail → ⋮ → *Download message*), so the parsers can be
      written and tested against real templates.
- [ ] **3.2 Daily digest of strong matches** · S–M · [NEXT_PHASE "Alerts"](NEXT_PHASE.md#alerts)
      **Needs:** where to send it: an email account to send from (Gmail app password works for SMTP too), or a Telegram
      bot token (from @BotFather) and your chat id.
- [ ] **3.7 AI match notes and cover letters (Claude API)** · M
      **Needs:** an Anthropic API key, and a monthly budget you're comfortable with. Only the top ~20 new jobs a day
      would be sent, cached per job.

### Next up: can be built without anything from you

Nothing left in this group: 3.0, 3.5, 3.6 and 3.9 are built (above). The items under *Later* and in section 4 can also
be built without anything from you.

### Later

- [ ] **3.10 Tracker extras**: contacts, interview rounds, offer details, analytics. · M
- [ ] **3.11 Better search and de-duplication**: Postgres full-text search and fuzzy title matching (`pg_trgm`). · M
- [ ] **3.12 More sources**: Careerjet (partner API), Findwork.dev (free key). · S each
- [ ] **3.13 Push notifications** (Web Push or Telegram). · M

---

## 4. Engineering groundwork

- [x] **4.1 Tests** · *started 30 Nov.* `npm test` in `j-hunter-be` (50 tests: scoring, salary conversion, classification,
      de-duplication, keyword rotation, careers-board URLs, browser import, resume reading) and `python -m unittest` in
      `scraper-service` (9 tests: row conversion).
      Still to add: API tests (Supertest), connector mapping tests with saved responses, a UI smoke test.
- [x] **4.2 Database migrations** · *done 30 Nov.* `config/migrate.js` + `migrations/NNN-*.js`, run once at start-up in a
      transaction, recorded in `schema_migrations`. How to add one: `j-hunter-be/README.md` → "Changing the schema".
- [ ] **4.3 Login** · M. Needed before any deployment.
- [ ] **4.4 Deployment** · M. Dockerfile + compose, or Render/Railway + Neon/Supabase. Keep the crawler local.
      *Started 2 Dec:* `start-server` runs everything under PM2 on one machine, and the API has rate limits. Still
      needed before the internet: login (4.3), HTTPS (a reverse proxy such as Caddy, with `TRUST_PROXY=1`).
- [ ] **4.5 Monitoring** · S. Alert when a source fails 3 runs in a row; structured logs.

---

## Suggested order from here

1. **2.9** and **2.10** (click through the new screens, try the extension) and section 1 (profile, first backup).
   Uploading your resume on the Profile page is the quickest way to do the profile review.
2. **3.1 email import** and **3.2 digest** as soon as you have the Gmail app password and sample emails.
3. **4.1** API tests, then **4.3 login** before any deployment.

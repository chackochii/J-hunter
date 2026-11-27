# J-Hunter: what's pending

The working to-do list: what's left to fix in what's built, and the features worth building next, in a suggested order.
Details and designs for the bigger features are in [NEXT_PHASE.md](NEXT_PHASE.md); this file links to them rather than
repeating them.

*Last updated: 27 Nov 2026.* Tick items off (`- [x]`) as you go.

**Effort:** **S** = under half a day · **M** = 1–2 days · **L** = 3 days or more

---

## Where things stand

| Area | Status |
|---|---|
| Backend, frontend, scoring, tracker, auto-refresh, Sources page | ✅ Phase 1 done |
| 10 free sources (company boards + remote boards) | ✅ Working (fixed 27 Nov: company-network certificate issue) |
| Crawlers: LinkedIn, Naukri, Indeed, Glassdoor | ✅ Working. LinkedIn is partly blocked (see 2.1) |
| Adzuna, Jooble, JSearch (need API keys) | ⏸ Parked: keys not available |
| Database | ✅ Docker container `jhunter-db` on port 5437, 1,128 jobs after the first refresh |
| Tests, migrations, login, deployment | ❌ Not started |

---

## 1. Things only you can do

- [ ] **Review your profile** (Profile page). It still has the default values and no name. Check your skills (and which are
      core ★), years of experience, preferred titles, search keywords, avoid-keywords and cities. Saving re-scores every job,
      and the crawlers search with your *search keywords*, so this directly changes what you get.
- [ ] **Start using the tracker.** It's empty. Save the jobs you like and move them through Applied → Interview → Offer.
      Several features below (reminders, analytics) depend on it.
- [ ] **Put the project in git** (it isn't a repository yet), so you have history and a backup:
      `git init`, `git add .`, `git commit -m "Phase 1 + crawlers"`. `.env`, `.venv` and `node_modules` are already
      git-ignored. Check `git status` doesn't list `j-hunter-be/.env` before the first commit.
- [ ] **Decide about the local PostgreSQL 17 service.** It still runs on this computer, but its `postgres` password is
      unknown, so J-Hunter now uses the `jhunter-db` Docker container instead. Either leave it, or reset its password
      in pgAdmin and point `j-hunter-be/.env` back at port 5432 if you'd rather not depend on Docker Desktop.

---

## 2. Fixes and loose ends in what's built

Small things found while building and testing the crawler. Most are **S**.

- [ ] **2.1 LinkedIn's remote search gets blocked every run** · S
      With the slower pacing (27 Nov), the 3 keyword searches now get through, with only 1 job page per search blocked.
      The 4th search (remote) is blocked outright (HTTP 429), which pauses LinkedIn for 60 minutes. Fix options: skip the
      remote search for LinkedIn, run it only on alternate runs, or wait longer before it.
      *Where:* `j-hunter-be/modules/source/connectors/scraper.js` (`searches`, `pauseMs`).
- [ ] **2.2 One command to start everything** · S
      Today it's 3–4 separate windows (Docker Desktop, scraper, backend, frontend), in the right order. Add a `start-all.cmd`
      (and `.sh`) at the root, or have the backend start the scraper itself when `ENABLE_SCRAPERS=true` and the service
      isn't answering.
- [ ] **2.3 Show the crawler's status on the Sources page** · S
      When the scraper isn't running, or a site is paused, you only find out from each card's error after a refresh. Read
      `GET /health` from the scraper and show a banner ("Scraper service not running" / "LinkedIn paused until 14:30").
      The pause is also in memory only, so restarting the service clears it. It could be kept in a file instead.
- [ ] **2.4 `docker-compose.yml` doesn't fit this computer** · S
      Its database uses port 5433, which another project (`alkhaleej-db-1`) already uses here, and its user/password differ
      from the `jhunter-db` container that's actually running. Make the port configurable
      (`"${JHUNTER_DB_PORT:-5433}:5432"`) and either move `jhunter-db` under compose or update the README tip.
- [ ] **2.5 Node version in the README** · S
      The README says Node 20+, but the company-network certificate fix (`USE_SYSTEM_CA`) needs Node 22.19+ or 24.5+.
      State that, or say that older Node needs `NODE_EXTRA_CA_CERTS`.
- [ ] **2.6 `start.cmd` name trap** · S (optional)
      In Command Prompt, a bare `start.cmd` runs the built-in `start` command. It's documented, but renaming it to
      `run.cmd` or `start-scraper.cmd` removes the trap. Update the READMEs, the `scraper.js` error message and `setupHint`.
- [ ] **2.7 Back up the database** · S
      The tracker data you'll add matters more than the jobs, and it lives only in the `jhunter-pgdata` Docker volume.
      Add a `backup.cmd` that runs `pg_dump` into a dated file (`docker exec jhunter-db pg_dump -U postgres jhunter`).
- [ ] **2.8 Keyed sources are untested** · parked
      Adzuna, Jooble and JSearch are built to their docs but never run. If you ever get a key, add it to
      `j-hunter-be/.env` and check the Sources page after the next refresh.

---

## 3. Upcoming features

In a suggested order: what helps the job hunt most, soonest, comes first.

### Next up

- [ ] **3.1 Job-alert email import (Gmail)** · M · [NEXT_PHASE B1](NEXT_PHASE.md#b1-job-alert-email-import-recommended-tos-safe)
      LinkedIn, Naukri and Indeed send job-alert emails for saved searches. J-Hunter reads them from a Gmail label and turns
      each job into a card. This is within every site's terms, never gets blocked, and includes jobs only logged-in users
      see. It's the backup for when the crawlers break, and the way to add foundit, Instahyre, Cutshort and Hirist (they
      all send alerts too).
- [ ] **3.2 Daily digest of strong matches** · S–M · [NEXT_PHASE "Alerts"](NEXT_PHASE.md#alerts)
      One email (nodemailer + Gmail SMTP, or Resend) or Telegram message a day, with the new jobs scoring at or above your
      alert score, so you don't need to open the app to know there's something good.
- [ ] **3.3 Experience and salary filters** · S–M · [NEXT_PHASE "Data & sources"](NEXT_PHASE.md#data--sources)
      Store the parsed min/max years and salary as columns, convert salaries to INR LPA, and add "fits my experience" and
      "minimum salary" filters. Naukri and Indeed already supply both.
- [ ] **3.4 Follow-up reminders in the tracker** · S · [NEXT_PHASE "Tracker"](NEXT_PHASE.md#tracker)
      "Applied 7 days ago, no reply: follow up?" and next-step dates shown in the header bell.

### Soon after

- [ ] **3.5 "Save to J-Hunter" browser extension** · M · [NEXT_PHASE B2](NEXT_PHASE.md#b2-save-to-j-hunter-browser-extension-tos-friendly-you-click)
      A button on LinkedIn, Naukri and Indeed job pages that saves the job you're looking at (and optionally adds it to
      the tracker). New endpoint `POST /api/jobs/import`.
- [ ] **3.6 Resume upload** · M · [NEXT_PHASE "Matching & AI"](NEXT_PHASE.md#matching--ai)
      Upload a PDF/DOCX resume, extract skills and years, and pre-fill the profile.
- [ ] **3.7 AI match notes and cover letters (Claude API)** · M
      For your top matches only: a 3-line "why you fit / gaps / what to stress", and a draft cover letter or tailored resume
      bullets in the job drawer. Cached per job, so the cost stays small.
- [ ] **3.8 "Not interested because…"** · S–M
      When you hide a job, pick a reason (too senior, wrong stack, location, company). J-Hunter adjusts the scoring so similar
      jobs rank lower.
- [ ] **3.9 More company careers boards** · M · [NEXT_PHASE "Data & sources"](NEXT_PHASE.md#data--sources)
      Workday, SmartRecruiters, Workable and Recruitee have public job JSON, and many Indian companies use them. Plus a
      **company list manager** in the UI (add a slug, check it live), instead of editing `config/companies.js`.

### Later

- [ ] **3.10 Tracker extras**: contacts (recruiter, referrer), interview rounds with dates, offer details, and analytics
      (applications per week, response rate by source). · M
- [ ] **3.11 Better search and de-duplication**: Postgres full-text search (`tsvector` + GIN index) and fuzzy matching of
      near-identical titles at the same company (`pg_trgm`). · M
- [ ] **3.12 More sources**: Careerjet (partner API) and Findwork.dev (free key). foundit, Wellfound, Instahyre, Cutshort
      and Hirist have no API and no crawler, so they're best covered by 3.1 and 3.5. · S each
- [ ] **3.13 Push notifications** (Web Push or Telegram) so alerts arrive with the app closed. · M

---

## 4. Engineering groundwork

Do these before the project grows much more, and all of them **before deploying it anywhere**.

- [ ] **4.1 Tests** · M. There are none yet. Start with the parts most likely to break silently:
      - `classify.js` and `scoring.js` (bucket and score for sample jobs)
      - each connector's mapping, with saved API responses as fixtures
      - `scraper-service/app/normalize.py` (pytest, with saved JobSpy rows)
      - the API (Supertest) and one Playwright smoke test for the UI
- [ ] **4.2 Database migrations** · S–M. `config/db.js` uses `sequelize.sync()`, which only creates missing tables and
      won't change existing ones. Switch to migrations (umzug or sequelize-cli) **before the next schema change**
      (3.3 needs one).
- [ ] **4.3 Login** · M. There's no authentication, which is fine on localhost only. Needed before any deployment.
- [ ] **4.4 Deployment** · M. A Dockerfile plus compose for the app and Postgres, or Render/Railway with Neon/Supabase,
      with the refresh as its own worker. The crawler is meant for personal use, so keep it local or leave it off when
      deployed.
- [ ] **4.5 Monitoring** · S. Alert when a source fails 3 runs in a row (a sign the site or API changed), and move to
      structured logs.

---

## Suggested order

1. Section 1 (your profile, git), then **2.1** and **2.2**. Small, and they make daily use smoother.
2. **3.1 email import**, then **3.2 digest**. The most value for the job hunt.
3. **4.2 migrations**, then **3.3 filters** and **3.4 reminders**.
4. **4.1 tests**, alongside whatever comes next.
5. The rest in the order you need them.

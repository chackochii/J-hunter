# J-Hunter: next phase plan

Phase 1 (done) is the React + Express + PostgreSQL/Sequelize app with 10 live sources, 3 key-based sources,
match scoring, the application tracker, auto-refresh, alerts and the Sources page.

> **Update, 27 Nov 2026: B4 is built.** API keys for Adzuna, Jooble and JSearch weren't available, so the opt-in crawler
> service now reads **LinkedIn, Naukri, Indeed and Glassdoor** ([scraper-service/](scraper-service/) +
> `j-hunter-be/modules/source/connectors/scraper.js`), with the guardrails described in B4. Setup and settings are in
> [scraper-service/README.md](scraper-service/README.md). B1 (email import) and B2 (extension) remain the ToS-safe
> options if the crawlers get blocked too often.

This document covers what you asked to defer: **LinkedIn, Naukri and Indeed** (by crawler/scraper if possible),
followed by the other improvements worth doing next.

---

## Part A: LinkedIn, Naukri and Indeed

### A0. The honest picture first

| | LinkedIn | Naukri | Indeed |
|---|---|---|---|
| Public jobs API | No (partner programs only) | No | Publisher API closed to new sign-ups |
| Terms on scraping | User Agreement §8.2 prohibits scraping and bots. LinkedIn sued over this (hiQ v. LinkedIn; hiQ lost on breach of contract in 2022). | Terms prohibit automated access and data extraction. | Terms prohibit scraping. |
| Technical blocking | Rate limits, HTTP 429/999 responses, login walls; can restrict a **logged-in account** permanently | Bot detection and captchas on the search API | Cloudflare bot protection |
| Risk to you | High if you use your own logged-in account; moderate when logged out | Moderate | Moderate (IP blocks) |

**Bottom line:** scraping these three sites is technically possible at small scale (open-source tools do it), but it breaks
their terms, it breaks often, and the risk falls on you, especially your LinkedIn account. So the plan
puts the **legitimate options first** (B1–B3). The scraper (B4) is an **opt-in, personal-use-only module, off by default**.

### A1. Already available: JSearch (Google for Jobs)

Phase 1 already contains this connector (`j-hunter-be/modules/source/connectors/keyedApis.js → jsearch`). Add `RAPIDAPI_KEY` to `j-hunter-be/.env`.
Google for Jobs indexes LinkedIn, Indeed, Naukri, Glassdoor and foundit postings. Each result names its
`job_publisher` (for example "LinkedIn"), and J-Hunter shows it as **"via LinkedIn (via JSearch)"** with the link going to that site.

**Do this first.** It covers a large share of what you'd get from the three sites, with no ToS problem.
Free tier ≈ 200 req/month; for more, raise `JSEARCH_MAX_QUERIES` on a paid tier.

Similarly, **Jooble** (`JOOBLE_API_KEY`) and **Adzuna** (`ADZUNA_APP_ID/KEY`) carry many Naukri and Indeed listings.

---

## Part B: implementation options

### B1. Job-alert email import (recommended; ToS-safe)

All three sites send **job-alert emails** for saved searches. Your inbox belongs to you, so reading it is allowed.

**How it works**
1. On LinkedIn, Naukri and Indeed, create job alerts (e.g. "MERN developer, Bengaluru/Remote, 2–5 yrs", daily).
2. In Gmail, create a filter that labels them `J-Hunter`.
3. J-Hunter reads that label with the **Gmail API** (OAuth, scope `gmail.readonly`) or IMAP (app password), parses each
   email, and turns every job in it into a normal J-Hunter job.

**Build steps**
- `j-hunter-be/modules/source/connectors/emailAlerts.js`, a connector with the same shape as the others (`key`, `fetch()` returning raw jobs).
- `j-hunter-be/utils/gmail.js` holds the OAuth flow (`googleapis` package). Store the refresh token in a new `Credential` table, encrypted
  with a key from `.env`.
- One parser per sender (they are simple HTML emails):
  - `jobalerts-noreply@linkedin.com`: job cards with title, company, location and a `linkedin.com/comm/jobs/view/<id>` link
  - `naukrialerts@naukri.com` (or similar): title, company, experience, salary, location, `naukri.com/job-listings-…` link
  - `alert@indeed.com`: title, company, location, `in.indeed.com/rc/clk?jk=<id>` link
- Clean tracking parameters from the URLs. Use the site's job id as `sourceJobId` and set `dedupeById: true`.
- Write parser tests with saved sample emails (`j-hunter-be/test/fixtures/*.eml`), because templates change occasionally.
- Mark processed message IDs so each email is read once.

**Pros:** within every site's terms, no blocking, includes jobs only visible to logged-in users. **Cons:** you only get
what the alerts send (usually 10–25 per email) and descriptions are short, so the score relies more on the title.

### B2. "Save to J-Hunter" browser extension (ToS-friendly, you click) — ✅ built 1 Dec 2026

*As built:* [extension/](extension/) (setup in its README) and `POST /api/jobs/import`. Besides the on-page button on
the three sites, the toolbar popup saves a job from any page and lets you correct what it read. The original plan follows.

A small Chrome/Edge extension (Manifest V3). When **you** are viewing a job on LinkedIn, Naukri or Indeed, it adds a
**Save to J-Hunter** button. Clicking it reads the page you already see (title, company, location, description) and sends it to J-Hunter.

- Content scripts for `linkedin.com/jobs/view/*`, `naukri.com/job-listings-*` and `in.indeed.com/viewjob*`.
- New API endpoint: `POST /api/jobs/import` → normalise → classify → score → upsert (re-use `normalizeJob`).
- One job per click, initiated by you: no crawling, and nothing beyond what you'd copy and paste.
- Optionally also create the tracker card in the same click.

### B3. More legitimate aggregators

> **Update, 2 Dec 2026:** Instahyre, Cutshort and Wellfound are now read from their public pages (unofficial, robots.txt
> checked; see SOURCES.md section 1c). foundit and Hirist can't be read without getting past their protection, so the
> browser extension's button covers them.

- **Careerjet** partner API (needs an affiliate ID). It aggregates many Indian boards.
- **Findwork.dev** API (free key), developer jobs.
- **USAJobs / Reed / Adzuna other countries** only if you later target those markets.

### B4. Opt-in crawler service (LinkedIn / Indeed / Naukri), at your own risk — ✅ built 27 Nov 2026

*As built:* the service also covers Glassdoor and listens on port 5100 (8000 is often taken). Each site is its own
source on the Sources page, every 12 h. Each run does 3 keyword searches (rotating through your keywords) and 1 remote
search, 20 results each. Unlike the sketch below, jobs are de-duplicated by title + company rather than by site id,
so a job seen on LinkedIn and Naukri becomes one card. The original plan follows.

If you still want direct listings from the three sites, do it as a **separate Python FastAPI microservice**, which fits your
FastAPI experience, wrapping the open-source **[JobSpy](https://github.com/speedyapply/JobSpy)** library (`python-jobspy`).
It already supports LinkedIn, Indeed, Naukri, Glassdoor and Google.

```
J-hunter/
  scraper-service/            ← new (Python 3.11+, FastAPI)
    app/main.py               GET /health, GET /jobs?site=linkedin&q=...&location=India&hours_old=24&limit=25
    app/normalize.py          → J-Hunter raw-job shape (title, company, location, url, postedAt, descriptionText, remote…)
    requirements.txt          fastapi, uvicorn, python-jobspy, pydantic
  j-hunter-be/modules/source/connectors/scraper.js   ← new connector that calls the service
```

**Sketch of the service:**

```python
# scraper-service/app/main.py
from fastapi import FastAPI, Query
from jobspy import scrape_jobs

app = FastAPI()

@app.get("/jobs")
def jobs(site: str = Query(pattern="^(linkedin|indeed|naukri)$"), q: str = "MERN developer",
         location: str = "India", hours_old: int = 24, limit: int = Query(25, le=50)):
    df = scrape_jobs(site_name=[site], search_term=q, location=location, results_wanted=limit,
                     hours_old=hours_old, country_indeed="India", linkedin_fetch_description=False)
    return [normalize(row) for row in df.to_dict("records")]
```

**Guardrails (required in this design):**
- **Off by default.** The Node connector only switches on when `SCRAPER_SERVICE_URL` is set **and** `ENABLE_SCRAPERS=true`.
  The Sources page shows a clear "unofficial / at your own risk" label.
- **Never use your own logged-in LinkedIn session or cookies.** Logged-out only, so your account is never at risk.
- **Low volume:** 1 run per site per 12–24 h, ≤ 25 results per query, ≤ 3 queries, `minIntervalMinutes: 720` or more.
- **Back off, don't fight:** on HTTP 429/999, captcha or block pages, mark the source `error` and wait for the next scheduled run.
  Don't add proxy rotation or other measures to get around blocking.
- **Personal use only.** Don't republish the data or expose it publicly.
- Keep it isolated: if it breaks (it will, when the sites change), the rest of J-Hunter keeps working.

**Node side (`j-hunter-be/modules/source/connectors/scraper.js`):** same connector shape as the rest. Call `GET {SCRAPER_SERVICE_URL}/jobs` for each
site, set `via: 'LinkedIn (unofficial)'` etc., `dedupeById: true`, `minIntervalMinutes: 720`, and `isEnabled: () => ENABLE_SCRAPERS && URL`.

**Effort:** about 1–2 days for the service, connector and tests. Expect ongoing maintenance whenever the sites change.

### Recommended order

1. Add the JSearch + Jooble + Adzuna keys (15 minutes, no code).
2. Build **B1 (email import)**, the best long-term ToS-safe source for LinkedIn, Naukri and Indeed.
3. Build **B2 (extension)** for one-click saving while browsing.
4. Only if still needed: **B4**, opt-in and low-volume. *(Done: keys weren't available, so B4 was built first.)*

---

## Part C: other next-phase improvements

### Data & sources
- [ ] *(Workday, SmartRecruiters and Recruitee built 1 Dec 2026. Workable's API returned no jobs. Keka, Darwinbox, Zoho
      Recruit and Freshteam are still open.)*
      **More India company boards:** Workday (`<company>.wd*.myworkdayjobs.com/wday/cxs/...` JSON used by its own career sites),
      SmartRecruiters public API (`api.smartrecruiters.com/v1/companies/<id>/postings`), Workable widget API, Recruitee,
      Keka / Darwinbox / Zoho Recruit / Freshteam career portals (common with Indian startups).
- [x] **Company list manager in the UI**: add a Greenhouse/Lever/Ashby slug, validate it live, store it in a `companies` table. *(built 1 Dec 2026: Sources page)*
- [ ] **Better de-duplication**: fuzzy title similarity (pg_trgm `similarity()`) within the same company across sources.
- [ ] **Salary normalisation**: convert to INR LPA (and USD/yr), plus a minimum-salary filter.
- [ ] **Experience filter**: store the parsed min/max years as columns and filter on them.

### Matching & AI
- [x] **Resume upload**: parse PDF/DOCX (`pdf-parse`, `mammoth`), extract skills and years, pre-fill the profile. *(built 1 Dec 2026: Profile page)*
- [ ] **LLM-assisted match notes** (e.g. Claude API): for the top N jobs only, a 3-line "why you fit / gaps / what to emphasise",
      cached per job and profile version.
- [ ] **Tailored cover letter / resume bullets** generated from the job description and your resume, editable in the drawer.
- [ ] **"Not interested because…"** feedback (too senior, wrong stack, location) that adjusts scoring weights.

### Alerts
- [ ] **Email digest** (nodemailer + SMTP or Resend): daily summary of new jobs ≥ alert score.
- [ ] **Telegram / WhatsApp bot**: push strong matches to your phone.
- [ ] **Web Push** (service worker) so alerts arrive even with the tab closed.

### Tracker
- [ ] Follow-up reminders (e.g. "no reply 7 days after applying").
- [ ] Contacts per application (recruiter, referrer), interview rounds with dates, offer details.
- [ ] Analytics: applications per week, response rate by source, time-to-interview.

### Engineering
- [ ] **Sequelize migrations** (`sequelize-cli` or `umzug`) instead of `sync()`, before the schema changes again.
- [ ] **Postgres full-text search**: `tsvector` column + GIN index for title/description search.
- [ ] **Tests**: Vitest/Jest for `classify.js`, `scoring.js` and each connector's mapping (with saved API fixtures);
      Supertest for the API; one Playwright smoke test for the UI.
- [ ] **Auth**: phase 1 has **no login**, so keep it on localhost. Before deploying anywhere, add auth
      (e.g. a single-user password + session, or OAuth) and HTTPS.
- [ ] **Deployment**: Dockerfile + compose (app + Postgres), or Render/Railway + Neon/Supabase. Run the refresh as its own
      worker/cron process.
- [ ] **Observability**: structured logs (pino), and a per-source failure alert when a source errors 3 runs in a row.

---

## Known limitations of phase 1

- The key-based connectors (Adzuna, Jooble, JSearch) are untested without keys; check the Sources page after adding them.
- Remotive's free API only exposes a small, 24-hour-delayed subset of its jobs.
- India "work from office" coverage without keys comes from 42 company careers boards. Add the Adzuna/Jooble keys for broad coverage.
- "Remote India vs Remote outside India" and "open to India" come from location text. A few jobs will be misread.
  The badge says *Region unclear* when the text doesn't say.
- Experience requirements are parsed with regexes ("3+ years", "2–5 yrs"). Unusual wording may be missed.

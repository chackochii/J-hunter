# scraper-service

A small local API that crawls **LinkedIn, Naukri, Indeed and Glassdoor** for J-Hunter. These four sites
have no public jobs API, so the backend ([j-hunter-be](../j-hunter-be)) reads them through this service
instead of through paid or keyed APIs.

**Stack:** Python 3.11+ · FastAPI · [JobSpy](https://github.com/speedyapply/JobSpy) (`python-jobspy`) · Uvicorn

> **Unofficial, at your own risk.** All four sites' terms of use forbid scraping. This service only runs
> public, logged-out searches (your accounts and cookies are never used), at low volume, for personal use.
> Don't republish what it collects. If a site blocks it, it stops and waits rather than working around
> the block.

## Run

Windows:

```bat
scraper-service\start.cmd
```

macOS / Linux:

```bash
./scraper-service/start.sh
```

The first run creates `.venv` and installs [requirements.txt](requirements.txt), which takes about a minute.
The service then listens on **http://127.0.0.1:5100**. Only this computer can reach it. Set
`SCRAPER_PORT` to use another port.

Then, in `j-hunter-be/.env`:

```ini
ENABLE_SCRAPERS=true
SCRAPER_SERVICE_URL=http://127.0.0.1:5100
```

Restart the backend. LinkedIn, Naukri, Indeed and Glassdoor then show up on the **Sources** page and run
with every refresh, at most once every 12 hours per site.

Keep the service running whenever the backend runs. If it is stopped, those four sources show an error
on the Sources page ("The scraper service isn't running…") and the other sources keep working.

## What a refresh does

For each site, the backend (`j-hunter-be/modules/source/connectors/scraper.js`) runs:

- **3 searches** built from your profile's *search keywords* ("MERN" becomes "MERN developer"). The 3
  keywords rotate every 12 hours, so all of your keywords get searched over time.
- **1 remote-only search** for your first keyword. LinkedIn skips it: in testing, LinkedIn blocked that 4th search every run,
  which paused it for an hour. Remote LinkedIn jobs still come in through the keyword searches.
- In **India**, for jobs posted in the **last 72 hours**, **20 results** per search, with a 5–10 second
  pause between searches (20–30 seconds for LinkedIn).

The jobs then go through the same pipeline as every other source. Non-developer roles are dropped, each
job is put into a bucket and scored, and duplicates are merged with the same job from other boards.

The backend settings in `j-hunter-be/.env` (all optional):

| Variable | Default | Meaning |
|---|---|---|
| `ENABLE_SCRAPERS` | `false` | Master switch |
| `SCRAPER_SERVICE_URL` | – | Where this service runs, e.g. `http://127.0.0.1:5100` |
| `SCRAPER_SITES` | `linkedin,naukri,indeed,glassdoor` | Which sites to crawl |
| `SCRAPER_MAX_QUERIES` | `3` (max 6) | Keyword searches per site per run (plus 1 remote search) |
| `SCRAPER_RESULTS_PER_QUERY` | `20` (5–50) | Results per search |
| `SCRAPER_HOURS_OLD` | `72` | Only jobs posted in the last N hours |
| `SCRAPER_INTERVAL_MINUTES` | `720` (min 360) | Minimum time between runs of each site |

## API

| Method & path | Description |
|---|---|
| `GET /health` | `{ ok, jobspy, sites, caBundle, paused }` |
| `GET /jobs?site=linkedin&q=MERN developer` | One search. Optional: `location` (default `India`), `remote` (`true`/`false`), `hours_old` (1–720, default 72), `limit` (1–50, default 20), `country` (Indeed/Glassdoor, default `india`) |
| `GET /docs` | Interactive API docs (FastAPI) |

`/jobs` returns `{ site, query, remote, count, seconds, warnings, jobs: [...] }`. Each job is already in
J-Hunter's raw-job shape: `title, company, location, remote, workMode, salary…, tags, descriptionHtml,
url, postedAt, via`. Errors:

| Status | When |
|---|---|
| `429` | The site blocked an earlier request and is paused (see below) |
| `409` | A search on the same site is already running |
| `502` | The site returned an error and no jobs |
| `422` / `400` | Invalid parameters |

## Guardrails built in

- **Logged-out only:** no accounts, cookies or sessions.
- **One search per site at a time**, at most 50 results each.
- **Polite pacing:** JobSpy waits 3–7 s between result pages. LinkedIn job pages, which hold the
  description, are opened 3–6 s apart. Once LinkedIn throttles (HTTP 429), the rest of that search
  skips job pages, so those jobs arrive with title, company, location and link but no description, and
  score on the title only.
- **Back off, don't fight:** when a site answers 403 / 429 / 999 or shows a captcha, it is **paused for 60
  minutes** (`SCRAPER_COOLDOWN_MINUTES`) and the backend waits for its next scheduled run. There are no
  proxies, no captcha solving and no retries. Pauses are saved in `.cache/paused.json`, so restarting the
  service doesn't lift one early. The J-Hunter Sources page shows which site is paused and until when.

## Two fixes on top of JobSpy

Both are in [app/main.py](app/main.py) and switch themselves off with a log warning if JobSpy changes:

1. **Naukri relevance.** With an age limit, JobSpy sorts Naukri by date, which returns unrelated new jobs
   ("Process Engineer" for "MERN developer"). The service keeps the age limit but sorts by relevance.
2. **LinkedIn pacing**, as described above.

## Company networks (SSL errors)

On networks that inspect HTTPS (common on work laptops), Python rejects every site with
`CERTIFICATE_VERIFY_FAILED: self-signed certificate in certificate chain`. To avoid this, the service builds
a CA bundle from certifi plus your operating system's trusted certificates, and writes it to
`.cache/ca-bundle.pem`. Certificate checks stay on. Settings for this service:

| Variable | Default | Meaning |
|---|---|---|
| `SCRAPER_CA_CERT` | – | Use this PEM file instead of the built bundle |
| `SCRAPER_SYSTEM_CA` | `true` | `false` = certifi's certificates only |
| `SCRAPER_COOLDOWN_MINUTES` | `60` | How long a site stays paused after it blocks a request |
| `SCRAPER_PORT` | `5100` | Port used by `start.cmd` / `start.sh` |

## When a site stops working

Job sites change their pages, and JobSpy follows within days. Update it first:

```bash
scraper-service\.venv\Scripts\python -m pip install -U python-jobspy     # macOS/Linux: .venv/bin/python
```

Then restart the service. Google Jobs is supported by JobSpy but returned no results when tested on
27 Nov 2026, so it isn't used.

## Files

```
scraper-service/
├─ app/main.py        FastAPI app: /health, /jobs, guardrails, the two JobSpy fixes
├─ app/normalize.py   JobSpy row → J-Hunter raw job (location, remote/hybrid, salary, experience, text fixes)
├─ app/certs.py       CA bundle (certifi + OS trust store)
├─ tests/             unit tests for normalize.py
├─ requirements.txt
└─ start.cmd · start.sh
```

## Tests

```bash
.venv\Scripts\python -m unittest      # in the scraper-service folder; macOS/Linux: .venv/bin/python -m unittest
```

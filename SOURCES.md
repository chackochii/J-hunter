# J-Hunter: where the jobs come from

Every website and API J-Hunter reads, what it provides, and its terms of use.
The live status of each one (last fetch, errors, job counts) is on the **Sources** page in the app.

All sources below were tested from this machine on **26 Nov 2026**. The "first run" column is from the test refresh:
*fetched* = jobs returned by the API, *kept* = jobs after removing non-developer roles, jobs outside India that aren't remote, and old postings.

## 1. Connected now (no API key needed)

| # | Source | Website | What J-Hunter calls | Buckets | First run (fetched → kept) | Terms we follow |
|---|---|---|---|---|---|---|
| 1 | **Greenhouse** company boards (22 companies) | greenhouse.com | `https://boards-api.greenhouse.io/v1/boards/<company>/jobs?content=true` | India office, Remote India, Remote intl | 646 → 362 | Official public Job Board API published for each company. Links go to the company's careers page. |
| 2 | **Lever** company boards (8 companies) | lever.co | `https://api.lever.co/v0/postings/<company>?mode=json` | India office, Remote India | 314 → 39 | Official public Postings API. Links go to the company's careers page. |
| 3 | **Ashby** company boards (12 companies) | ashbyhq.com | `https://api.ashbyhq.com/posting-api/job-board/<company>` | India office, Remote India | 92 → 47 | Official public Job Posting API. Links go to the company's careers page. |
| 4 | **Himalayas** | himalayas.app | `https://himalayas.app/jobs/api/search?q=<keyword>&country=India` (+ worldwide) | Remote India, Remote intl | 245 → 200 | Free API; link back to the Himalayas job page. |
| 5 | **Remotive** | remotive.com | `https://remotive.com/api/remote-jobs` | Remote intl | 16 → 7 | Credit Remotive and link to the Remotive URL. **Max ~4 fetches/day** (J-Hunter: every 6 h). Listings are delayed 24 h. Don't republish to other job sites. |
| 6 | **Remote OK** | remoteok.com | `https://remoteok.com/api` | Remote intl | 100 → 34 | Link back to the Remote OK job URL with a *followed* link (no `nofollow`) and mention "Remote OK". Don't use their logo. |
| 7 | **We Work Remotely** | weworkremotely.com | RSS: `/categories/remote-full-stack-programming-jobs.rss`, `…back-end…`, `…front-end…` | Remote intl | 273 → 161 | Public RSS feeds; link to the original listing. |
| 8 | **Jobicy** | jobicy.com | `https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering&geo=apac` and `geo=anywhere` | Remote intl | 68 → 63 | Credit Jobicy with a direct link; Apply buttons must go to the original Jobicy URL. (No India filter, so we use APAC + Anywhere.) |
| 9 | **Arbeitnow** | arbeitnow.com | `https://www.arbeitnow.com/api/job-board-api?page=1..2` | Remote intl | 37 → 11 | Free API, "please do not abuse"; link back. Mostly Germany/EU, so only remote roles are kept, marked *region-restricted*. |
| 10 | **Hacker News: "Who is hiring?"** | news.ycombinator.com | Algolia HN API: `hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring` then `search?tags=comment,story_<id>` | Remote intl, Remote India | 134 → 71 | Public API. Each job is a comment in the monthly thread; we link to the comment. Refreshed every 12 h. |

### More company boards (added 1 Dec 2026)

| Source | Website | What J-Hunter calls | Buckets | First run (fetched → kept) | Terms we follow |
|---|---|---|---|---|---|
| **SmartRecruiters** company boards (6 companies) | smartrecruiters.com | `https://api.smartrecruiters.com/v1/companies/<company>/postings?country=in`, then one request per developer posting for its description (up to 40 per company) | India office, Remote India | 135 → 135 | Official public Posting API. Links go to the company's careers page. Every 12 h. |
| **Recruitee** company boards (1 company) | recruitee.com | `https://<company>.recruitee.com/api/offers/` | India office, Remote India | 22 → 1 | Official careers-site API. Links go to the company's careers page. |
| **Workday** company boards (5 companies) | workday.com | `https://<tenant>.wdN.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs` (up to 4 searches: your keywords + "India"), then up to 15 job pages per company | India office, Remote India | 75 → 75 | The JSON each company's own Workday careers site loads. **Not a documented API**, so it may change. Kept to low volume, every 12 h. Links go to the company's careers page. |

For SmartRecruiters and Workday, *fetched* already counts only developer roles in India, because descriptions are
requested for those alone. **Workable** was tried too, but its public widget API returned no jobs for every company
tested, so it isn't connected.

### Companies read through the ATS boards

Add, switch off or remove companies on the **Sources** page ("Company careers boards"): paste the careers-page URL.
`j-hunter-be/config/companies.js` holds the built-in list below, which seeds the `companies` table. Every one had open
roles in India when it was added (26 Nov 2026; SmartRecruiters, Recruitee and Workday on 1 Dec 2026).

- **Greenhouse:** Okta, Zscaler, MongoDB, Databricks, Stripe, Rubrik, GitLab, Zeta Global, InMobi, HackerRank, Elastic, Twilio, Druva, Coinbase, Sumo Logic, Datadog, Groww, Observe.AI, New Relic, Yugabyte, Figma, Grafana Labs
- **Lever:** Paytm, Meesho, Zeta, Mindtickle, FamPay, CRED, Outreach, Pocket FM
- **Ashby:** Sarvam AI, Plane, SigNoz, Atlan, Composio, Ashby, OpenAI, Perplexity, Cursor, Temporal, Notion, Clerk
- **SmartRecruiters:** Freshworks, ServiceNow, Experian, NielsenIQ, Wise, Bosch
- **Recruitee:** Atlys
- **Workday:** NVIDIA, Salesforce, Adobe, PayPal, Intel

## 1b. Crawlers: LinkedIn, Naukri, Indeed, Glassdoor (unofficial, no key needed)

Read through the local **[scraper-service](scraper-service/)** (Python + FastAPI + the open-source
[JobSpy](https://github.com/speedyapply/JobSpy) library). Switched on with `ENABLE_SCRAPERS=true` and
`SCRAPER_SERVICE_URL` in `j-hunter-be/.env`. **None of these sites offers a public jobs API, and all four sites' terms
forbid scraping.** J-Hunter only runs logged-out searches (no account or cookies), at low volume, for personal use,
and pauses a site when it blocks a request. Use at your own risk, and don't republish the data.

Each site runs at most every **12 h**. Each run does 3 keyword searches from your profile (rotating every 12 h) and
1 remote-only search, all in India, for jobs from the last 72 h, with 20 results each. LinkedIn skips the remote-only search
(it was blocked every run in testing).

Tested on **27 Nov 2026** (one full run, before de-duplication):

| # | Source | What the crawler reads | Buckets | Test run (fetched → kept) | Notes |
|---|---|---|---|---|---|
| 14 | **LinkedIn Jobs** | `linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings` (public, logged-out search) + `/jobs/view/<id>` for the description | India office, Remote India | 50 → 50 | LinkedIn throttles logged-out traffic fast. Most jobs came without a description, and the 3rd search was blocked, so LinkedIn was paused for an hour. Since then the job-page delay is 3–6 s and searches are 20–30 s apart: on 27 Nov the 3 keyword searches got through (1 job page blocked per search) but the remote search was blocked, so LinkedIn now skips it. |
| 15 | **Naukri.com** | `naukri.com/jobapi/v3/search` (the API behind its own search page) | India office, Remote India | 80 → 80 | Includes experience ranges ("2-5 Yrs"), skills and work-from-office / hybrid / remote. Sorted by relevance (see scraper-service/README.md). |
| 16 | **Indeed India** | Indeed job search for India (the API its mobile app uses) | India office, Remote India | 60 → 58 | Often has salaries in INR. |
| 17 | **Glassdoor India** | `glassdoor.co.in` job search | India office, Remote India | 61 → 59 | Many jobs are also on Indeed and are merged into one card. |

Together: 247 jobs kept → 187 after de-duplication (19 found on 2+ sites); 143 scored ≥ 60 and 99 scored ≥ 80 against the
default profile. Each card links to the job on the original site.

## 1c. India tech-hiring sites: Instahyre, Cutshort, Wellfound (unofficial, no key needed)

Read by the backend itself (`j-hunter-be/modules/source/connectors/indiaBoards.js`), no service needed. On with the same
switch as the crawlers, `ENABLE_SCRAPERS=true`; `INDIA_BOARD_SITES` chooses which. **None of them has a public jobs API and
their terms don't permit automated collection**, so this is unofficial, personal use only, like section 1b. Guardrails:

- **robots.txt first:** every page is checked against the site's robots.txt (re-read every 12 h; Crawl-delay honoured).
  A disallowed page is never requested. A robots.txt that can't be read stops the site.
- **Honest and logged out:** J-Hunter's own user agent (`J-Hunter/1.0 (personal job-search aggregator)`), no account,
  no cookies, nothing that pretends to be a browser.
- **Low volume:** each site at most every **12 h**, 3–4 pages per run, 3–4 s between requests.
- **Back off:** HTTP 403 / 429 or a bot-check page stops that site for the run, with no retries and no attempt to get
  past it.

Tested on **2 Dec 2026** (one run each):

| # | Source | What it reads | Buckets | Test run (fetched → kept) | Notes |
|---|---|---|---|---|---|
| 21 | **Instahyre** | `instahyre.com/api/v1/job_search?skills=<keyword>&years=<yours>` (the search its own site uses; robots.txt allows every path) for 3 keywords, then up to 20 job pages for their JobPosting data | India office, Remote India | 85 → 70 | Descriptions and dates come from the job pages. "Work From Home" jobs are remote in India. |
| 22 | **Cutshort** | Public listing pages `cutshort.io/jobs/<skill>-jobs` (3 skills) and `/jobs/remote-<skill>-jobs`, 50 jobs each | India office, Remote India | 99 → 93 | Full descriptions, skills, salary in INR and experience range. No posting date (first-seen date is used). Pages exist for nodejs, reactjs, python, mern-stack…, not for "Full Stack", which is skipped. Cutshort's own public API and MCP are for recruiters, not job seekers. |
| 23 | **Wellfound** | Public role pages `wellfound.com/role/l/<role>/india` and `/role/r/<role>` (remote), 3 per run | India office, Remote India, Remote intl | 91 → 54 | Title, company, places, remote policy, salary and years only: job pages are behind a Cloudflare check, so descriptions aren't read and these jobs are marked *Scored on title only*. |

## 2. Built in, switched on by a free API key

These connectors are written to each provider's public documentation. **They have not been tested end-to-end** because no keys were available. Add the key to `j-hunter-be/.env`, restart, and check the Sources page after the first refresh.

| # | Source | Sign up | Env vars | What it adds |
|---|---|---|---|---|
| 11 | **Adzuna India** | https://developer.adzuna.com/signup | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Large India aggregator: office + remote jobs from many Indian boards, with INR salaries. |
| 12 | **Jooble India** | https://jooble.org/api/about | `JOOBLE_API_KEY` | Aggregates Naukri, Indeed, Shine, TimesJobs, company sites. The original site is shown as "Jooble · naukri.com" etc. |
| 13 | **JSearch (Google for Jobs)** via RapidAPI | https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch | `RAPIDAPI_KEY` | Google's job index. Each result names its publisher (**LinkedIn, Indeed, Naukri.com, Glassdoor**, foundit…) and links there. This is the ToS-safe alternative to the crawlers in section 1b. Free tier ≈ 200 requests/month, so J-Hunter runs it once a day with 4 queries. |

## 3. Not connected

Checked on 2 Dec 2026. Both can be read only by getting past the site's protection, which J-Hunter doesn't do.

| Site | Why it's not connected | Coverage today |
|---|---|---|
| **foundit (Monster India)** | Its servers answer every request from J-Hunter with HTTP 403 (Akamai bot protection), even for robots.txt. | The browser extension's button on foundit job pages; Jooble / Adzuna if keys are added. |
| **Hirist.tech** | Its public pages carry no jobs: the lists load in the browser from a private API, which J-Hunter doesn't call. | The browser extension's button on Hirist job pages. |

## 4. Checked and not used

| Site | Result |
|---|---|
| The Muse API (`themuse.com/api/public/jobs`) | HTTP 403 / 404 from this network; mostly US on-site roles anyway. |
| Lever board "plaid" | 404 (company moved off Lever). Not relevant. |

## How attribution works in the app

- Every job card shows **"via <source>"** linking to the original listing. When the same job is on several boards, all of them are listed.
- **Open / Open & apply** always goes to the original posting URL, never a copy.
- Links to sources use `rel="noopener"` without `nofollow`, as Remote OK requires.
- Request rates per source: company boards, Himalayas, Remotive, Remote OK, WWR, Jobicy and Arbeitnow every **6 h**; Hacker News, the LinkedIn, Naukri, Indeed and Glassdoor crawlers, and Instahyre, Cutshort and Wellfound every **12 h**; JSearch every **24 h**. The header's *Refresh* button respects these intervals. *Fetch now* on the Sources page overrides them, so use it sparingly, and especially rarely for the crawlers.

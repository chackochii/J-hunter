"""J-Hunter scraper service.

A small local API around the open-source JobSpy library (https://github.com/speedyapply/JobSpy). It runs
public, logged-out job searches on LinkedIn, Naukri, Indeed and Glassdoor and returns the results in
J-Hunter's raw-job shape. The J-Hunter backend calls it from
j-hunter-be/modules/source/connectors/scraper.js.

Guardrails (these sites have no public jobs API, and their terms forbid scraping):
  - logged-out only: no accounts, cookies or sessions are ever used
  - small requests: at most 50 results per search, and one search per site at a time
  - back off, don't fight: when a site blocks a request (403 / 429 / 999 / captcha), that site is paused
    for SCRAPER_COOLDOWN_MINUTES instead of being retried. No proxies, no captcha solving.
  - binds to 127.0.0.1 by default, so only this computer can call it
"""

import json
import logging
import os
import random
import re
import threading
import time
from datetime import datetime, timedelta, timezone
from importlib.metadata import version
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from jobspy import scrape_jobs

from .certs import CACHE_DIR, ca_bundle_path
from .normalize import SITE_LABEL, normalize_rows

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("scraper")

SiteKey = Literal["linkedin", "naukri", "indeed", "glassdoor"]
SITES = list(SITE_LABEL)

COOLDOWN = timedelta(minutes=int(os.getenv("SCRAPER_COOLDOWN_MINUTES", "60")))
BLOCKED_RX = re.compile(r"\b(403|429|999)\b|blocked|captcha|too many requests|rate.?limit", re.I)

CA_BUNDLE = ca_bundle_path()


def _naukri_by_relevance() -> None:
    """JobSpy sorts Naukri by date whenever an age limit is set, which buries the matching jobs under
    unrelated new ones ("Process Engineer" for "MERN developer"). Keep the age limit, sort by relevance."""
    from jobspy.naukri import Naukri

    original = getattr(Naukri, "_search_params", None)
    if original is None:
        log.warning("JobSpy has changed: Naukri results will be sorted by date, not relevance")
        return

    def search_params(self):
        params = original(self)
        params.pop("sort", None)
        return params

    Naukri._search_params = search_params


LINKEDIN_PAGE_DELAY = (3.0, 6.0)  # seconds before each LinkedIn job page


def _linkedin_polite_pages() -> None:
    """JobSpy opens LinkedIn job pages (for the description) back to back, which LinkedIn answers with
    HTTP 429 after a few. Wait a little before each page, and once LinkedIn throttles, stop opening job
    pages for the rest of that search (those jobs keep their title, company and link)."""
    from jobspy.linkedin import LinkedIn

    original = getattr(LinkedIn, "_fetch_details", None)
    if original is None:
        log.warning("JobSpy has changed: LinkedIn job pages are fetched without a delay")
        return

    def fetch_details(self, job_id):
        if getattr(self, "_jhunter_throttled", False):
            return {}
        time.sleep(random.uniform(*LINKEDIN_PAGE_DELAY))
        seen = len(self.warnings)
        details = original(self, job_id)
        if any("429" in w for w in self.warnings[seen:]):
            self._jhunter_throttled = True
        return details

    LinkedIn._fetch_details = fetch_details


_naukri_by_relevance()
_linkedin_polite_pages()


def _tidy_warnings(warnings: list[str]) -> list[str]:
    """One line for all 'job <id>: …' warnings instead of one per job."""
    per_job = [w for w in warnings if w.startswith("job ")]
    out = [w for w in warnings if not w.startswith("job ")]
    if per_job:
        reason = per_job[0].split(": ", 1)[-1]
        out.append(f"{len(per_job)} job page(s) couldn't be opened ({reason}), so those jobs have no description")
    return [w.replace(" (blocked: use a proxy)", " (blocked)") for w in out]


_site_locks = {site: threading.Lock() for site in SITES}

# Paused sites are kept in a file so that restarting the service doesn't lift a pause early.
PAUSE_FILE = CACHE_DIR / "paused.json"


def _load_paused() -> dict[str, datetime]:
    try:
        data = json.loads(PAUSE_FILE.read_text(encoding="utf-8"))
        return {site: datetime.fromisoformat(until) for site, until in data.items() if site in SITES}
    except (OSError, ValueError, AttributeError):
        return {}


def _save_paused() -> None:
    now = _now()
    try:
        CACHE_DIR.mkdir(exist_ok=True)
        live = {site: until.isoformat() for site, until in _paused_until.items() if until > now}
        PAUSE_FILE.write_text(json.dumps(live), encoding="utf-8")
    except OSError as err:
        log.warning("Could not save the paused sites to %s: %s", PAUSE_FILE, err)


_paused_until: dict[str, datetime] = _load_paused()

app = FastAPI(
    title="J-Hunter scraper service",
    version="1.0.0",
    description="Logged-out job searches on LinkedIn, Naukri, Indeed and Glassdoor via JobSpy, for personal use.",
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _paused() -> dict[str, str]:
    now = _now()
    return {site: until.isoformat() for site, until in _paused_until.items() if until > now}


@app.get("/health")
def health():
    return {
        "ok": True,
        "jobspy": version("python-jobspy"),
        "sites": SITES,
        "caBundle": "certifi + system store" if CA_BUNDLE else "certifi",
        "paused": _paused(),
    }


@app.get("/jobs")
def jobs(
    site: SiteKey,
    q: str = Query(..., min_length=2, max_length=100, description="Search term, e.g. 'MERN developer'"),
    location: str = Query("India", max_length=100),
    country: str = Query("india", max_length=40, description="Indeed / Glassdoor country"),
    remote: bool = Query(False, description="Only remote jobs"),
    hours_old: int = Query(72, ge=1, le=720, description="Only jobs posted in the last N hours"),
    limit: int = Query(20, ge=1, le=50, description="Results wanted"),
):
    label = SITE_LABEL[site]
    until = _paused_until.get(site)
    if until and until > _now():
        raise HTTPException(
            429,
            f"{label} is paused until {until.astimezone():%d %b %H:%M} because it blocked the last request. "
            "It will be tried again on the next scheduled run after that.",
        )
    if not _site_locks[site].acquire(blocking=False):
        raise HTTPException(409, f"A {label} search is already running. Try again when it finishes.")

    started = time.monotonic()
    try:
        df = scrape_jobs(
            site_name=[site],
            search_term=q,
            location=location,
            country_indeed=country,
            is_remote=remote,
            hours_old=hours_old,
            results_wanted=limit,
            description_format="html",
            fetch_description=True,
            ca_cert=CA_BUNDLE,
            verbose=0,
        )
    except ValueError as err:  # invalid argument (e.g. unknown country)
        raise HTTPException(400, str(err)) from None
    finally:
        _site_locks[site].release()

    error = (df.attrs.get("errors") or {}).get(site)
    warnings = _tidy_warnings([str(w) for w in (df.attrs.get("warnings") or {}).get(site) or []])
    found = normalize_rows(df.to_dict("records"), site=site, remote_search=remote, search_location=location)
    seconds = round(time.monotonic() - started, 1)

    if error:
        error = str(error).replace(" (blocked: use a proxy)", " (blocked)")
        if BLOCKED_RX.search(error):
            _paused_until[site] = _now() + COOLDOWN
            _save_paused()
            log.warning("%s blocked a request; paused for %s", label, COOLDOWN)
        if not found:
            log.warning("%s q=%r remote=%s failed in %ss: %s", label, q, remote, seconds, error)
            raise HTTPException(502, f"{label}: {error}")
        warnings.append(error)

    log.info("%s q=%r remote=%s → %d jobs in %ss", label, q, remote, len(found), seconds)
    return {
        "site": site,
        "query": q,
        "remote": remote,
        "count": len(found),
        "seconds": seconds,
        "warnings": warnings,
        "jobs": found,
    }

"""JobSpy rows → the raw-job shape J-Hunter's Node connectors return.

The Node side (j-hunter-be/modules/refresh/service/aggregatorService.js → normalizeJob) then sanitises
the HTML, keeps developer roles only, sorts each job into a bucket and scores it.
"""

import html
import math
import re
from datetime import date, datetime

SITE_LABEL = {"linkedin": "LinkedIn", "naukri": "Naukri", "indeed": "Indeed", "glassdoor": "Glassdoor"}

# Indeed gives Indian locations as "TS, India"; show the state's name instead.
INDIAN_STATES = {
    "AP": "Andhra Pradesh", "AS": "Assam", "BR": "Bihar", "CG": "Chhattisgarh", "CH": "Chandigarh",
    "DL": "Delhi", "GA": "Goa", "GJ": "Gujarat", "HP": "Himachal Pradesh", "HR": "Haryana",
    "JH": "Jharkhand", "JK": "Jammu and Kashmir", "KA": "Karnataka", "KL": "Kerala", "MH": "Maharashtra",
    "MP": "Madhya Pradesh", "OD": "Odisha", "OR": "Odisha", "PB": "Punjab", "PY": "Puducherry",
    "RJ": "Rajasthan", "TN": "Tamil Nadu", "TS": "Telangana", "TG": "Telangana", "UK": "Uttarakhand",
    "UP": "Uttar Pradesh", "WB": "West Bengal",
}
STATE_CODE_RX = re.compile(r"(?<![A-Za-z])([A-Z]{2})(?=,\s*India$)")

PERIOD = {"yearly": "year", "monthly": "month", "weekly": "week", "daily": "day", "hourly": "hour"}

JOB_TYPE = {
    "fulltime": "Full-time",
    "parttime": "Part-time",
    "contract": "Contract",
    "temporary": "Temporary",
    "internship": "Internship",
    "perdiem": "Per diem",
    "volunteer": "Volunteer",
    "other": "Other",
}


def _val(v):
    """None for missing values (None, NaN, NaT, empty strings)."""
    if v is None:
        return None
    if isinstance(v, float) and math.isnan(v):
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    try:
        if v != v:  # pandas NaT / NA
            return None
    except (TypeError, ValueError):
        pass
    return v


def _fix_text(text: str) -> str:
    """Repair UTF-8 that was decoded as Windows-1252 somewhere upstream ("Â " for a non-breaking space)."""
    if not any(marker in text for marker in ("Ã", "Â", "â€")):
        return text
    try:
        return text.encode("cp1252").decode("utf-8")
    except UnicodeError:
        return text.replace("Â ", " ").replace("â€™", "’").replace("â€“", "–")


def _num(v):
    v = _val(v)
    try:
        return float(v) if v is not None else None
    except (TypeError, ValueError):
        return None


def _iso(v):
    v = _val(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    return str(v) if v is not None else None


def _split(v):
    v = _val(v)
    if v is None:
        return []
    items = v if isinstance(v, (list, tuple)) else str(v).split(",")
    return [s.strip() for s in items if s and str(s).strip()]


def _work_mode(row, remote_search):
    """(remote, workMode) as J-Hunter's classify() expects: True/False/None and an optional mode."""
    wfh = (_val(row.get("work_from_home_type")) or "").lower()  # Naukri: "Work from office", "Hybrid", "Remote"…
    if "hybrid" in wfh:
        return None, "hybrid"
    if "remote" in wfh or "home" in wfh or "wfh" in wfh:
        return True, None
    if _val(row.get("is_remote")) is True or remote_search:
        return True, None
    if "office" in wfh:
        return False, None
    return None, None  # unknown: classify() looks at the location and title text


def _location(row, search_location):
    location = _val(row.get("location"))
    if not location:
        # No location on the job: it came from a search in `search_location` (e.g. "India").
        return search_location or ""
    return STATE_CODE_RX.sub(lambda m: INDIAN_STATES.get(m.group(1), m.group(1)), location)


def normalize_row(row: dict, site: str, remote_search: bool = False, search_location: str = "") -> dict | None:
    title = _val(row.get("title"))
    url = _val(row.get("job_url"))
    if not title or not url:
        return None

    title = _fix_text(title)
    description = _fix_text(_val(row.get("description")) or "")
    experience = _val(row.get("experience_range"))  # Naukri: "2-5 Yrs"
    if experience:
        # J-Hunter's scorer reads "Experience: 2-5 Yrs" from the description text.
        description = f"<p><strong>Experience:</strong> {html.escape(str(experience))}</p>{description}"

    remote, work_mode = _work_mode(row, remote_search)
    location = _location(row, search_location)
    low, high = _num(row.get("min_amount")), _num(row.get("max_amount"))
    job_types = [JOB_TYPE.get(t.lower(), t) for t in _split(row.get("job_type"))]

    job = {
        "sourceJobId": _val(row.get("id")),
        "title": title,
        "company": _val(row.get("company")),
        "companyLogo": _val(row.get("company_logo")),
        "location": location,
        "country": "India" if "india" in location.lower() else None,
        "remote": remote,
        "employmentType": ", ".join(job_types) or None,
        "seniority": _val(row.get("job_level")),
        "salaryMin": low,
        "salaryMax": high,
        "salaryCurrency": _val(row.get("currency")) if (low or high) else None,
        "salaryPeriod": PERIOD.get((_val(row.get("interval")) or "").lower()) if (low or high) else None,
        "tags": _split(row.get("skills"))[:15],
        "descriptionHtml": description,
        "url": url,
        "applyUrl": _val(row.get("job_url_direct")),
        "postedAt": _iso(row.get("date_posted")),
        "via": SITE_LABEL.get(site, site),
    }
    if work_mode:
        job["workMode"] = work_mode
    return job


def normalize_rows(rows: list[dict], site: str, remote_search: bool = False, search_location: str = "") -> list[dict]:
    seen, out = set(), []
    for row in rows:
        job = normalize_row(row, site, remote_search, search_location)
        if job and job["url"] not in seen:
            seen.add(job["url"])
            out.append(job)
    return out

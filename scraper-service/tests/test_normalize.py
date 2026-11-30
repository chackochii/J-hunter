"""JobSpy rows → J-Hunter raw jobs. Run from scraper-service:  .venv\\Scripts\\python -m unittest"""

import unittest
from datetime import date

from app.normalize import _fix_text, _location, _work_mode, normalize_row, normalize_rows


class LocationTests(unittest.TestCase):
    def test_state_codes_are_spelled_out(self):
        self.assertEqual(_location({"location": "Hyderabad, TS, India"}, "India"), "Hyderabad, Telangana, India")
        self.assertEqual(_location({"location": "Pune, MH, India"}, "India"), "Pune, Maharashtra, India")

    def test_a_job_without_location_gets_the_search_location(self):
        self.assertEqual(_location({"location": None}, "India"), "India")
        self.assertEqual(_location({}, ""), "")


class WorkModeTests(unittest.TestCase):
    def test_naukri_work_from_home_type(self):
        self.assertEqual(_work_mode({"work_from_home_type": "Hybrid"}, False), (None, "hybrid"))
        self.assertEqual(_work_mode({"work_from_home_type": "Work from office"}, False), (False, None))
        self.assertEqual(_work_mode({"work_from_home_type": "Remote"}, False), (True, None))

    def test_remote_flag_and_remote_searches(self):
        self.assertEqual(_work_mode({"is_remote": True}, False), (True, None))
        self.assertEqual(_work_mode({}, True), (True, None))
        self.assertEqual(_work_mode({}, False), (None, None))


class TextTests(unittest.TestCase):
    def test_mojibake_is_repaired(self):
        self.assertEqual(_fix_text("ReactÂ developer"), "React developer")
        self.assertEqual(_fix_text("Itâ€™s remote"), "It’s remote")

    def test_clean_text_is_left_alone(self):
        self.assertEqual(_fix_text("Node.js – Pune"), "Node.js – Pune")


class NormalizeRowTests(unittest.TestCase):
    ROW = {
        "id": "nk-1",
        "title": "Node.js Developer",
        "job_url": "https://www.naukri.com/job-listings-1",
        "company": "Acme",
        "location": "Pune, MH, India",
        "experience_range": "2-5 Yrs",
        "description": "<p>Build APIs</p>",
        "work_from_home_type": "Hybrid",
        "min_amount": 600000.0,
        "max_amount": 900000.0,
        "currency": "INR",
        "interval": "yearly",
        "skills": "Node.js, MongoDB",
        "date_posted": date(2026, 11, 27),
    }

    def test_a_naukri_row(self):
        job = normalize_row(self.ROW, "naukri", search_location="India")
        self.assertEqual(job["location"], "Pune, Maharashtra, India")
        self.assertEqual(job["country"], "India")
        self.assertTrue(job["descriptionHtml"].startswith("<p><strong>Experience:</strong> 2-5 Yrs</p>"))
        self.assertEqual(job["workMode"], "hybrid")
        self.assertIsNone(job["remote"])
        self.assertEqual((job["salaryMin"], job["salaryMax"], job["salaryCurrency"], job["salaryPeriod"]), (600000.0, 900000.0, "INR", "year"))
        self.assertEqual(job["tags"], ["Node.js", "MongoDB"])
        self.assertEqual(job["postedAt"], "2026-11-27")
        self.assertEqual(job["via"], "Naukri")
        self.assertEqual(job["sourceJobId"], "nk-1")

    def test_no_salary_means_no_currency_or_period(self):
        row = {**self.ROW, "min_amount": float("nan"), "max_amount": None}
        job = normalize_row(row, "naukri")
        self.assertIsNone(job["salaryCurrency"])
        self.assertIsNone(job["salaryPeriod"])

    def test_rows_without_title_or_link_are_dropped_and_duplicates_merged(self):
        rows = [
            {"title": "A", "job_url": "https://example.com/1"},
            {"title": "A again", "job_url": "https://example.com/1"},
            {"title": None, "job_url": "https://example.com/2"},
            {"title": "B", "job_url": float("nan")},
        ]
        self.assertEqual([j["title"] for j in normalize_rows(rows, "indeed")], ["A"])


if __name__ == "__main__":
    unittest.main()

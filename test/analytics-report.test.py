import importlib.util
from datetime import datetime, timezone
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("analytics_report", Path(__file__).resolve().parents[1] / "deployment" / "analytics-report.py")
report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(report)


class AnalyticsReportTest(unittest.TestCase):
    def test_counts_only_valid_in_window_records(self):
        lines = [
            "LCEB_EVENT_V1 2026-12-25T10:00:00+00:00 session_start 3 practice fr",
            "LCEB_EVENT_V1 2026-12-25T10:00:01+00:00 content_session 3 practice fr",
            "LCEB_EVENT_V1 2026-12-25T10:00:02+00:00 puzzle_start 3 practice fr",
            "LCEB_EVENT_V1 2026-12-25T10:01:00+00:00 puzzle_solve_independent 3 practice fr",
            "LCEB_EVENT_V1 2026-12-25T10:01:02+00:00 content_session 6 timed en",
            "LCEB_EVENT_V1 2026-12-25T10:01:03+00:00 hint_request 6 timed en",
            "LCEB_EVENT_V1 2026-12-01T10:01:03+00:00 content_session 6 timed en",
            "LCEB_EVENT_V1 2026-12-25T10:01:03+00:00 unknown 6 timed en",
            "LCEB_EVENT_V1 2026-12-25T10:01:03+00:00 hint_request 6 timed en email@example.com",
            "LCEB_EVENT_V1 unknown session_start 3 practice fr",
            "noise from standard nginx access log",
        ]
        data = report.summarize(lines, datetime(2026, 12, 24, tzinfo=timezone.utc), datetime(2026, 12, 26, tzinfo=timezone.utc))
        self.assertEqual(data["totals"]["session_start"], 1)
        self.assertEqual(data["totals"]["content_session"], 2)
        self.assertEqual(data["totals"]["puzzle_solve_independent"], 1)
        self.assertEqual(data["totals"]["hint_request"], 1)
        self.assertEqual(data["by_content"]["6/timed"]["content_session"], 1)
        self.assertEqual(data["by_language"]["en"]["hint_request"], 1)
        self.assertEqual(data["by_day_utc"]["2026-12-25"]["puzzle_start"], 1)


if __name__ == "__main__":
    unittest.main()

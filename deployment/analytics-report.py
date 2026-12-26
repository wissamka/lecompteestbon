#!/usr/bin/env python3
"""Read anonymous gameplay counters from nginx's stdout (docker logs)."""
import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
import re
import sys

EVENTS = (
    "session_start", "content_session", "puzzle_start",
    "puzzle_solve_independent", "puzzle_solve_assisted", "hint_request",
)
LINE = re.compile(
    r"^LCEB_EVENT_V1 (\S+) (" + "|".join(EVENTS) +
    r") ([3-6]) (practice|timed) (fr|en)$"
)


def summarize(lines, start, end):
    """Aggregate event counts only. No session IDs or request metadata are retained."""
    total = Counter()
    content = {}
    daily = {}
    language = {}
    for line in lines:
        match = LINE.fullmatch(line.strip())
        if not match:
            continue
        timestamp, event, grade, mode, lang = match.groups()
        try:
            date = datetime.fromisoformat(timestamp)
            if date.tzinfo is None or not start <= date < end:
                continue
        except ValueError:
            continue
        total[event] += 1
        day = date.astimezone(timezone.utc).date().isoformat()
        daily.setdefault(day, Counter())[event] += 1
        language.setdefault(lang, Counter())[event] += 1
        content.setdefault(grade + "/" + mode, Counter())[event] += 1

    def counts(counter):
        return {event: counter[event] for event in EVENTS}

    return {
        "from_utc": start.isoformat(),
        "to_utc": end.isoformat(),
        "totals": counts(total),
        "by_content": {key: counts(c) for key, c in sorted(content.items())},
        "by_day_utc": {key: counts(c) for key, c in sorted(daily.items())},
        "by_language": {key: counts(c) for key, c in sorted(language.items())},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, default=30, help="lookback in days (default: 30)")
    parser.add_argument("--json", action="store_true", help="machine-readable aggregate output")
    args = parser.parse_args()
    if args.days < 1 or args.days > 365:
        parser.error("--days must be between 1 and 365")
    end = datetime.now(timezone.utc)
    report = summarize(sys.stdin, end - timedelta(days=args.days), end)
    if args.json:
        print(json.dumps(report, indent=2))
        return
    print("Le Compte est Bon • gameplay analytics (UTC)")
    print(report["from_utc"][:10], "to", report["to_utc"][:10])
    total = report["totals"]
    print("Engaged gameplay sessions:", total["session_start"])
    print("Content sessions:", total["content_session"])
    print("Challenges started:", total["puzzle_start"])
    print("Challenges solved:", total["puzzle_solve_independent"] + total["puzzle_solve_assisted"])
    print("  Independent:", total["puzzle_solve_independent"], "| Assisted:", total["puzzle_solve_assisted"])
    print("Hint requests:", total["hint_request"])
    columns = EVENTS[1:]
    for label, key in (("By grade / mode", "by_content"), ("By day (UTC)", "by_day_utc"), ("By language", "by_language")):
        print("\n" + label)
        print("Group".ljust(17), " ".join(name.rjust(13) for name in ("Content", "Started", "Independent", "Assisted", "Hints")))
        for group, counts in report[key].items():
            print(group.ljust(17), " ".join(str(counts[c]).rjust(13) for c in columns))
        if not report[key]:
            print("No recorded gameplay events for this period.")


if __name__ == "__main__":
    main()

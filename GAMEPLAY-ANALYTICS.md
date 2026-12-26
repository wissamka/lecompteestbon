# Anonymous gameplay analytics

Keep the existing free Cloudflare Web Analytics report for acquisition:
referrers, countries, visits, page views, devices and performance. The
first-party gameplay counters require no extra analytics service or paid
subscription.

## What is counted

| Counter | Definition |
| --- | --- |
| session_start | First accepted calculation or hint request in a tab after 30 minutes of inactivity |
| content_session | First such interaction with each grade/mode combination during that gameplay session |
| puzzle_start | First accepted calculation or hint request for a newly drawn puzzle |
| puzzle_solve_independent | First credited solve without a requested hint |
| puzzle_solve_assisted | First credited solve after a requested hint |
| hint_request | Each accepted hint request before completion |

Each event carries only a fixed grade, mode and interface language. No
identifiers, answer data, calculations, puzzle IDs, cookies, raw referrer,
IP address or user agent are retained in the dedicated gameplay log.
The same tab's session storage holds the last interaction time and the
grade/mode combinations already counted, with no user identifier. The
gameplay analytics respect browser Global Privacy Control and Do Not Track
and are disabled in local previews. Existing Cloudflare and hosting logs
are separate and their policies remain unchanged.

Gameplay sessions are approximate, not individual people or Cloudflare
visits. Mode/language can change during a puzzle. Starts and completions
can occur in different reporting periods, and content session totals can
exceed gameplay session totals. Browser blocks, new tabs, unavailable
storage and spoofed requests affect accuracy. These are directional
aggregate measurements, not linked per-user histories.

## Release and reports

Run the automated tests, build the site, and validate the updated nginx
configuration using the existing hosting team's approved deployment
procedure. Install the new module before switching the built page.
Do not re-run initial site provisioning. Verify the public site works,
there is one Cloudflare beacon, gameplay event requests return HTTP 204,
and the dedicated event log receives the expected counters. Verification
play contributes test events. This version is not live until deployed
and verified.

To generate a private report, pipe the gameplay container's existing
standard output logs into the Python 3 reporting script:

```sh
python3 deployment/analytics-report.py --days 30 < gameplay-container.log
```

Add `--json` for machine-readable totals and daily, grade/mode, and language
breakdowns. Do not serve these logs or reports from a public web route.
Counts are available only after deployment and while retained logs exist.

Tests:

```sh
npm test
python3 test/analytics-report.test.py
npm run build
```

With optional local Playwright/Chromium installed, run
`node test/browser-analytics.js` against the built assets. That test
intercepts all network requests and never sends production analytics.

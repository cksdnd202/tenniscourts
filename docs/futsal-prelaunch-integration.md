# Futsal prelaunch integration — 2026-12-17

Integrated `feature/futsal-web` into a task branch based on develop `3ea670d4`.

## Sitemap

- `/sitemap.xml` now includes `/futsal` and published futsal detail URLs.
- Existing `use_or_not = true` filtering remains mandatory, regardless of local preview flags.
- Pagination continues in batches of 1,000; hidden facilities are excluded.
- No separate futsal XML is required. The reusable sitemap query accepts futsal as well.

## Reminder preservation

- Latest multisport notification API, delivery policy, shared scheduling code, and mobile code are unchanged from develop.
- Detail-page conflicts retain both development-only futsal visibility and latest `canScheduleReminder` handling.
- Tennis, badminton, basketball, and futsal remain supported; unknown opening clocks use a selected same-day clock, and unknown opening dates remain blocked.
- No subscriptions, database rows, or production services were changed. No live push was sent.

## Verification

Passed: multisport scheduling/policy, subscription save/read/edit/delete, detail eligibility-first flow, futsal display/fees/preview isolation, sitemap pagination and hidden-row exclusion.

Production deployment, public visibility changes, store builds, and Google/Naver sitemap submissions are outside this change.

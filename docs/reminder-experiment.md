# Mobile web reminder CTA experiment

PostHog draft: https://us.posthog.com/project/576038/experiments/704812
Flag: `web-detail-reminder-cta`; `control` / `test`, device bucketing, 50/50.
The flag remains disabled with rollout 0%. Do not launch as part of code deployment.

## Scope and behavior

Only production courtskorea.com phone browsers below 1032px on tennis detail pages
that already offer the reminder banner and a booking link can enter. iPad/tablet,
desktop, native bridge/UA, `?app=1`, and the app HTML marker are excluded.
App source/native bottom actions are unchanged. No flag value means original UI.
A keeps the original banner; B removes it and adds 예약 알림 신청 to the left of
the existing mobile booking action. Rule-specific cards keep their booking links.

`ReminderExperiment` reads without emitting while flags load and emits the SDK
exposure after committing the assigned detail UI. No manual exposure event is sent.

## Measurement

- CTA: `app_promo_clicked`, `promo_source=detail_card`, with `placement` equal to
  `booking_banner` or `bottom_button`. Counts and conversion are separate metrics.
- Play outbound handoff: `app_handoff_store_clicked`, `promo_source=detail_card`,
  `action=store_open`, `os=android|ios`. Do not count an Android `app_open_attempt`
  as a store handoff. Android retains intent/app-open-first; only the missing-app
  fallback enters the tracked same-origin redirect. iPhone uses that redirect directly.
- The primary denominator is ALL experiment-exposed phone browsers, including
  iPhone, with a one-day conversion window. It is not an installation measurement.
- `/app-download` validates the facility path and variant; existing QR routes retain
  their original implementation. Tracking is bounded by the existing 1.2s helper and
  must never prevent store navigation. StrictMode does not double-record the handoff.

## Verification and release

Run `node scripts/test-reminder-experiment.cjs`,
`node scripts/test-app-promotion-analytics.cjs`, changed-file ESLint, and `npm run build`.
The component test mocks PostHog/navigation: it never enrolls production users.
Optional isolated visual fixtures after a build:
`REMINDER_FIXTURE_DIR=/tmp/reminder-preview node scripts/test-reminder-experiment.cjs`.
They are component previews, not a full-page browser E2E test.

Local production pages cannot enroll (hostname guard); test the A fallback and
`?app=1` there. Before actual launch, check on real Android Chrome both installed
and uninstalled cases, and on iPhone. Ad blockers/browser intent restrictions can
prevent events or redirects; a recorded handoff is an outbound action, not proof
that Google Play rendered or that an app was installed.

After deployment and explicit launch authorization, enable the 100% target gate
while keeping the 50/50 split. Start the planned seven-day period then, not on the
code preparation date. No automatic ending has been scheduled. Allow the final
one-day conversion window to mature before interpreting the complete cohort.

## Actual detail-page preview (development only)

Run `npm run dev -- --port 3093` on this feature worktree. Open an eligible detail:

- A: `http://127.0.0.1:3093/courts/incheon-yeonsu-munhwa-park-tennis?reminderPreview=control`
- B: `http://127.0.0.1:3093/courts/incheon-yeonsu-munhwa-park-tennis?reminderPreview=test`

The top local toolbar switches A/B or clears the override, preserving other query
parameters. Narrow desktop browsers can preview below 1032px without spoofing a
phone UA. The development server also supports private LAN addresses for phones
when started with `npm run dev:lan -- --port 3093`. Production builds and public
hostnames ignore the override. App/WebView/`?app=1` never show the preview toolbar
or B layout. PostHog configuration is not needed; no flag lookup/exposure or
promotion analytics is sent, and the reminder CTA does not navigate to app/store.
Booking and other existing detail controls retain their normal behavior.

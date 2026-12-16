# Android analytics collection investigation — 2026-12-15

## Confirmed evidence

- GA4 app property 559323666 and BigQuery authenticate and respond successfully.
- GA4 1.0.1 custom-event counts fell after Dec 1. First-open rows currently exist on Dec 1 (3) and Dec 6 (1). Dec 8, 9, 14 have no app events or daily/intraday export tables at the time checked. Absence alone does not prove zero real first launches.
- Play Console production: version code **40**, release name **40 (1.0.2)**, artifact versionName **1.0.1**, published Dec 2 17:21 KST, 100% rollout. Release name is not app versionName.
- Locally retained release APK/AAB **39**, built Dec 2 15:52, both contain the same Hermes bundle SHA256 `c0b8709cac2113c39c316d4b8f4e2d0f83feb7954efe361745f2aff637ceb2a0`.
- Disassembly of that bundle's analytics module contains literal `preview` and `false` for the analytics environment and collection flag. Native manifest also defaults collection to false. JS therefore never enables Firebase Analytics on that build. This explains a concrete release-build failure path; it does not prove code 40 has identical contents.
- Code 40 original download was attempted in Play Console but not obtained. No Android device was connected via ADB. Code 40 contents and live collection remain unverified.

## Fix

- `npm run android:production` under `apps/mobile` explicitly uses production analytics settings for prebuild and Gradle, disables stale dotenv injection, and uses a fresh EAS local production build to avoid reusing a preview JS bundle. EAS injects the existing production signing configuration; credentials are frozen and auto-submit is not enabled.
- Config plugin checks release JS bundle tasks and fails when production analytics settings are missing/false. EAS's explicitly named preview profile may still build an internal, analytics-disabled preview.
- Event logging now awaits Firebase's promise so rejected sends reach the existing error handler.
- Development/preview analytics remain disabled as before; ad identifiers and ad consent settings are unchanged.

## Verification

- `node apps/mobile/scripts/test-production-build.cjs`: passed, including stale preview values supplied to the wrapper.
- Mobile `./node_modules/.bin/tsc --noEmit`: passed.
- Android Expo export with the production environment: passed. Hermes disassembly confirms the analytics module embeds `production` and `true`.
- Android 41 (1.0.2) is built locally with the existing production credentials in the authorized release task. Play submission is explicitly excluded. Live event receipt still requires installing the updated app.

## Remaining release validation

1. Obtain the code 40 artifact or inspect a Play-installed device before claiming the exact deployed binary cause.
2. Build the next version with the production wrapper and existing authorized signing setup (increment versionCode beyond 40 as part of the release task).
3. On an authorized test device, verify `app_opened`, screen views, and reminder success events in Firebase DebugView; verify first_open on a clean test install separately. Debug events are not evidence of ordinary production reporting.
4. After approved Play rollout, verify new version production events in GA4/BigQuery. Previously uncollected history cannot be reconstructed from missing Analytics events.

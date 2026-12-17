# Mobile futsal readiness — 2026-12-17

- Added futsal to native home sport tabs, search groups, query allowlists, facility lookup, and labels.
- Reused the website futsal SVG and accent colors for native cards.
- Futsal filters use artificial grass instead of tennis hard/grass/clay choices.
- Native map routes preserve `sportType=futsal`, selected facility, and nearby-facility IDs. Map content remains the deployed web implementation.
- Existing multisport reminder code remains unchanged.

Validation: mobile TypeScript and targeted ESLint passed. Four-sport mock-backed search/list/detail and map-route tests passed. Rendered reminder sheet test passed target selection before clock selection and saving a selected same-day clock. Picker tests passed AM/PM, noon/midnight, and minute changes. Mock-backed persistence tests passed save/read/change/remove and unknown-date rejection; existing tennis before-open choices remain supported.

No APK/AAB, store release, web deployment, or production subscription changes were performed. On-device rendering and actual push receipt are not verified by these tests. A new native app build is required to deliver these native changes.

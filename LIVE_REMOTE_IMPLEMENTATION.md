# Live controls, appearance and phone remote checkpoint

Started 16 October 2026. User authorised the complete implementation plan.

Scope: independent live typography for stage/OBS, reliable live lower-third styles, isolated editable live sessions, activity insertion, late-start/exact remaining time, paired LAN phone viewers/controllers with approval, acknowledgements, deduplication, revocation and stale-connection reporting.

Status: feature implementation and local QA finished. Final full `npm test` passed (14 added actual live-session/host cases, real HTTP phone/packaged-server tests, background worker regression, and all prior tests). Final `npm run build` passed, producing `dist/assets/index-B8uja0n-.js` and a separate QR-code chunk. This is local verification, not physical-device or installer release certification.

Dependency audit: `npm audit --omit=dev --json` returned zero production advisories. Full audit returned 17 development/build-tool advisories (10 moderate, 7 high); details and remaining release work are in `LIVE_REMOTE_QA.md`. No broad force-upgrade was attempted.

UI QA on isolated localhost:5174: saved a four-activity QA preset, late-started activity 2 at 18:00, inserted a fifth live activity without altering the preset, set exact remaining to 07:30 while paused. A phone-browser tab on the actual LAN origin paired view-only, requested control, was approved on the laptop, then added +5 with an explicit acknowledgement; laptop and phone both showed 12:30. Stage, OBS full-screen and lower-third independent typography was verified from computed DOM styles. Lower-third switched Broadcast → Minimal without changing its URL; timer size doubled, weight changed 900 → 400, title shrank, and output stayed in bounds.

Issue found during background QA: the laptop timer's worker continued, but normal browser intervals could throttle remote hosting. Added shared reliablePulse workers for remote host, phone receiver and OBS polling, plus an in-flight guard against overlapping receiver requests. Subsequent built-app approval, editing, refresh, demotion and revocation tests passed. Actual worker implementation was regression-tested independently of window timers. True OS-minimized/physical-phone background operation remains a field check; the browser harness did not expose a hidden document state.

Final browser verification: all five lower-third presets changed without refreshing the URL while the timer counted down; styles also applied immediately through Settings. Independent stage/full/lower typography and safe bounds verified. A phone on the real LAN origin added time, approved the next item, inserted an item, joined a chosen activity with elapsed time and recovered after refresh. Demotion removed controls and revocation returned to pairing. A competing laptop tab was blocked instead of clearing the current host's timer. The saved QA preset stayed four activities / 75 minutes while the live run had six activities. Explicit zero/overtime entry is confirmed and covered by actual timer tests; earlier alarms are suppressed.

Cleanup and availability: temporary QA tabs were closed; QA phone access was disabled and the QA server stopped. The isolated QA run remains saved paused for recovery, and no main-origin user events/recordings were edited or cleared. Main `http://localhost:5173/` returned HTTP 200. Its idle tab was refreshed to release an old hot-reload host lease and left at Phone Remote with access disabled. Do not open another ordinary controller tab; use output/phone routes for receivers.

Detailed verification and limits: `LIVE_REMOTE_QA.md`. UI proof: `output/live-remote/phone-controller-verified.jpg`.

Design constraints:
- Never rewrite a saved preset from a live adjustment.
- Laptop timer is authoritative; phones submit validated, session/item-bound commands.
- Pairing and controller approval are required; host administration is loopback-only and authenticated.
- No command replay after reconnect. Every command has a unique ID and an acknowledged result.
- Existing source changes and user browser data must be preserved.

Verification checklist:
- Actual service regression: clone isolation, insertion, pause retention, late join, remaining override, restore and history.
- Actual relay regression: authentication, pending/view-only denial, approval/revocation, duplicate and stale commands, disconnect/reconnect.
- Full npm test and npm run build.
- Browser UI: stage/OBS typography and styles while running/paused, dialogs/navigation, live insertion/late join, phone pairing/controller flows.
- Actual phone hardware and OBS application checks must be reported separately if unavailable.

Launch: npm run dev -- --host 0.0.0.0 --port 5173 --strictPort
Use the laptop's LAN address on phones, not localhost. Restrict to a trusted local network; do not expose the server to the public internet.

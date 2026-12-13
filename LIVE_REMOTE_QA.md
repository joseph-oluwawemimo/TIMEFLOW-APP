# Live programme, display and phone remote — QA / handoff

Date: 16 October 2026, Africa/Lagos. Workspace: `C:\Users\user\.gemini\antigravity-ide\scratch\TIMEFLOW APP`.

## Implemented

- Independent live typography profiles for presentation/projector, OBS full screen, lower third and timer-only output: timer scale/weight, activity-title scale and event-title scale. Values are normalized and bounded to the display safe area.
- One live settings path updates the timer's cached configuration and broadcasts immediately, even while paused or idle. All lower-third style entry points use it. Stable source URLs no longer encode the selected style. OBS preview embeds the actual output at 1920 × 1080 instead of drawing an imitation.
- Saved presets are deep-cloned into live sessions. Insertion, allowance adjustments and schedule recovery update the live tree and flattened execution order together. Session snapshots persist the live changes for recovery. Original preset durations are retained for reporting.
- Live insertion beside the current/upcoming activity, title/duration/person in charge, with explicit extension permission for nested groups. Completed/current activities are not reset or silently shortened.
- Late start/join at any selected activity using already-used or remaining time; exact remaining-time adjustment; custom extra time. Explicit confirmation is required for zero/overtime late starts. Approval holds, Continuous advances, and old time-up alarms are not replayed.
- Imported elapsed time and earlier untracked activities are labelled separately from actual measured time. History includes the late-start offset rather than reporting it as measured duration.
- LAN phone pairing via locally generated QR code or six-digit code. View-only by default; control requests require laptop approval. Multiple ministers can view, and authorised controllers can pause/resume, approve/advance, grant extra time, set remaining time, insert/join activities and switch modes. Restart/skip/stop have confirmation dialogs.
- The laptop remains authoritative. Commands carry unique IDs plus session/item/revision context. Server-side permissions, serialized delivery, host-side revalidation, duplicate rejection, explicit acknowledgements, expiry and revocation prevent blind replay and double actions. Disconnected/stale phones disable controls.
- Host administration is loopback-only and authenticated. A second ordinary laptop tab cannot restore/discard the current host's session. Opening the laptop's LAN root routes users toward the paired phone screen instead of another timer host.
- Shared API handler is used by development, preview and packaged Electron servers. The packaged media server rejects paths outside its asset directory. The display relay is laptop-local; LAN clients use the authenticated phone API.

## Automated verification

Final `npm test` passed after all functional changes, including:

- Existing eight verification suites and 21 actual timer/voice/allocation service regressions.
- Existing event audio / approval-extra accounting, programme export, nesting and display-ordering tests.
- 14 additional actual live-session / phone-host regressions: clone isolation, immutable presets, insertion, nested-group atomicity, paused restore, exact remaining time, late-start measured-time accounting, immediate settings broadcasts, payload validation, stale commands, overtime grants and explicitly confirmed zero/overtime starts.
- Real HTTP relay tests with the actual timer implementation: pairing, view-only/pending denial, approval, two-controller concurrency, duplicate IDs, acknowledged results, wrong-session rejection, cross-origin denial, expiry, reconnect, demotion and revocation.
- Packaged server tests: media MIME, HEAD/ranges, invalid ranges, busy-port fallback, out-of-root path denial, cross-origin relay denial and unauthenticated phone API denial.
- Actual worker-pulse implementation test: callbacks do not depend on window intervals; worker failure is reported; fallback and cleanup are verified.

`npm run build` passed during final verification. QR generation is split into a separate lazy-loaded chunk. See the implementation checkpoint for the final build availability check.

## Browser verification

All browser writes used the isolated QA origin `localhost:5174`; phone browser used the actual LAN origin `192.168.0.108:5174`. Main-origin user data was not cleared or edited.

1. Created a four-activity silent QA preset. Late-started activity 2 with two minutes already used: countdown showed **18:00** of the original 20-minute activity.
2. Paused and inserted a three-minute activity; current countdown stayed **17:33**. Running order grew to five. Set exact remaining time to **07:30** without resuming.
3. Paired a phone-browser tab on the LAN address. It initially showed View only and no control buttons. Laptop approval enabled controls.
4. Phone +5 action returned an explicit acknowledgement; phone and laptop both changed **07:30 → 12:30**.
5. Switched mode from the phone, set two seconds, resumed, observed Approval wait at time-up, then approved the next activity from the phone. The inserted activity started at **03:00** and could be paused remotely.
6. Inserted a second activity from the phone, including person in charge. Joined the 45-minute sermon with two minutes already used: **43:00**, preserving pause state.
7. Reloaded the phone; its permission and current timer returned. Laptop demotion removed controls. Revocation returned it to pairing with an explicit error. Disabled all QA phone access afterwards.
8. Verified phone monitor and controller at **390 × 844**. Restored the browser's original viewport afterwards. Screenshot: `output/live-remote/phone-controller-verified.jpg`.
9. Lower-third timer changed **32px → 64px**, weight **900 → 400**, title **19.2px → 12px**, while paused. Source URL stayed unchanged. Stage and OBS-full typography were independently verified via computed styles; OBS-full enlarged timer remained in bounds.
10. With the timer running, switched all five lower-third styles (Modern, Church, Stage Bar, Broadcast, Minimal), without reloading the source. Every style appeared, timer continued counting, and each container stayed within the viewport. Settings' style selector also updated the output before Save.
11. Reloaded the laptop and continued its recovered run: all six live activities, 43-minute paused countdown and original preset were preserved. A competing laptop tab was blocked at the host-lease screen and could not clear the active run.
12. Event Manager still showed the saved preset as **four activities / 75 minutes**, while its edited live run had six activities.

## Debugging performed

- Background testing exposed the old remote heartbeat's ordinary-window-interval dependency. The timer worker continued, but remote hosting could become stale. Added shared worker-backed pulses for host/phone/OBS reception and an in-flight request guard. Subsequent built-app phone approval, editing and permission tests passed; worker independence is also covered by a regression test.
- A native inspection of true OS-minimized/background state was not available; the browser harness reported its document as visible. Do not claim a physical minimized-laptop test from this evidence.
- Development testing became resource-heavy with multiple output tabs. Closed temporary pages and switched to the built-app preview for the retest; only the agent's QA pages/server were stopped.
- Preview middleware originally relied on a method receiver that Vite does not preserve. Replaced it with a shared closure; actual preview launch and LAN operations passed afterwards.
- The new packaged-server Host check exposed a missing `URL` global in the VM test harness. Supplied the real Node URL global; the full suite then passed. This was not hidden by bypassing the server check.

## Usage and constraints

On the laptop, open **Phone Remote → Enable phone access**. Put phones and laptop on the same trusted Wi-Fi or hotspot. Scan the displayed QR code; request control if needed; approve that phone on the laptop. Phones must use the laptop's network address, not localhost.

Pairing codes expire in 15 minutes; paired access expires after eight hours. New codes do not revoke existing phones; Revoke or Disable & revoke all does. Up to 30 phones can pair. Failed pairing is rate-limited. No cloud account is needed, and QR generation is offline.

Keep the laptop awake and TIMEFLOW open. Do not expose this HTTP server through router port forwarding or the public internet. HTTP on a trusted LAN is not a claim of encrypted public-network transport. Windows firewall/private-network permission and Wi-Fi client isolation may need checking by the user; system security settings were not changed.

## Remaining release checks / limitations

- Actual Android/iPhone hardware, QR scanning through a camera, hotspot/firewall behaviour, phone screen lock/background and genuine OS-minimized laptop operation still need field testing. LAN browser testing is not physical-device certification.
- Actual OBS scene integration still needs a real OBS check. Browser-source rendering/synchronization and actual HTTP transport were tested; the OBS application itself was not operated.
- No new Windows installer was built, installed or uninstalled in this feature task. Full install → launch/use → uninstall remains required before a Windows release.
- `npm audit --omit=dev --json` reported **0** production-dependency advisories. Full audit reported **17** development/build-tool advisories (**10 moderate, 7 high**) involving Tailwind/glob/PostCSS and Electron-builder download/build chains. No Electron-runtime advisory appeared in this report. Some suggested changes are major or builder-version downgrades; no `audit fix --force` was run. Review/upgrade separately and rerun the full regression and installer QA before release.

Continue from these saved changes. Do not recreate the implementation or clear the user's main browser storage. Launch development with `npm run dev -- --host 0.0.0.0 --port 5173 --strictPort`; preview supports the same relay via `npm run preview -- --host 0.0.0.0 --port 5174 --strictPort` after building.

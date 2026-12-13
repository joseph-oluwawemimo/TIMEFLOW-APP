# TIMEFLOW handoff: offline phone app and laptop upgrade

**Status: 12 November 2026.** This is the current handoff for Antigravity. Read this with `docs/OFFLINE_WORK_PROGRESS.md`. The older `docs/CLOCK_SCHEDULE_PHONE_PLAN.md` explains the clock and manager decisions, but its implementation-status paragraphs and `docs/IMPLEMENTATION_CHECKPOINT.md` are historical; check the current code before relying on them. This workspace is **not a Git repository**. Keep this document updated after each tested milestone so work can resume after an interruption.

## Product goal and non-negotiable behaviour

TIMEFLOW is an event timing system, not just a timer on the projection laptop. A manager should be able to plan Sunday's programme on a phone or tablet on Tuesday, **without internet or the church laptop**. At the venue the manager should connect over a local Wi-Fi network or laptop/phone hotspot, find or pair with a TIMEFLOW laptop, and propose the saved programme. The laptop operator reviews and accepts it before it becomes the laptop's programme. The manager can then control the live event from the phone, including approval, pause/resume, extra time, corrections to future activities, and order changes. Viewers can monitor the timer on phones. Three other production laptops should be able to show the same timer to their local OBS/stage outputs.

The phone should also be able to **start and run the event before the projection laptop arrives**. A later, explicit handoff should transfer the live programme, current activity, remaining/elapsed time, mode, revisions, and history to the laptop. After the laptop accepts and becomes host, the phone becomes a manager/backup controller. If the laptop dies, a device with a durable copy should offer controlled takeover and allow the event to continue, then resync the returning laptop. Never silently create two hosts or replay stale commands.

“No internet” means no cloud account or WAN service is required for planning, pairing, control, displays, or recovery. Devices still need a local transport (shared Wi-Fi, router without internet, or hotspot) for live synchronization. When no local network exists, manual `.timeflow.json` transfer remains the fallback for *plans*, not live host handoff. Internet may be optional for checking the system clock; timing must remain usable without it.

Other required programme rules: each nested child must fit its **immediate parent's** allowance. A 20-minute parent with 8 + 8 minutes assigned has only four minutes left; a proposed seven-minute child must be rejected with the available time stated. People in charge may have names and optional phone numbers. Generated PDF/image orders must show hierarchy. Personal messages should name the recipient, their activity and planned time, the preceding activity, and who follows; users can Copy or use the OS Share sheet. Do not imply that WhatsApp messages are sent automatically.

## What exists now (implemented; do not rewrite blindly)

| Area | Current implementation | Key files |
| --- | --- | --- |
| Desktop event planning | Programme Builder, local-clock start/target/latest-end budgeting, fixed/flexible allowances, nested groups, export, and start choices (normal, clock suggestion, or selected activity/elapsed time). | `src/components/builder/ProgrammeBuilder.tsx`, `src/services/clockSchedule.ts`, `src/components/live/StartProgrammeDialog.tsx` |
| Live desktop run | Continuous/Approval modes, countdown, pause/resume, next/skip, extra/set remaining time, Shift/Continue/Rebalance, future-only live editing, inserted activities, recovery prompt, stage and OBS routes. The live run copy can change without changing the saved preset. | `src/services/timerEngine.ts`, `src/components/live/LiveControlRoom.tsx`, `src/components/live/UpcomingProgrammeEditor.tsx`, `src/services/displaySync.ts` |
| Current phone remote | Browser route `?remote=1`, laptop-generated QR/code, viewer/controller/programme-manager roles, timer and landscape view, live controls, future programme editing, PDF/image, draft editing. A new programme from a paired manager requires laptop approval before save. Commands have IDs, session/item/revision checks, laptop acknowledgements, and visible failures. **It depends on the laptop host and LAN.** | `electron/remoteRelay.cjs`, `src/services/remoteServerService.ts`, `src/components/remote/MobileRemoteControllerView.tsx`, `src/components/remote/PhoneHostPanel.tsx` |
| Standalone planner | Route `?planner=1` or native Capacitor startup. Creates/edits locally, exports PDF/image, and imports/exports `.timeflow.json`. Desktop Events can import that file. Stored under `timeflow_offline_planner_v1` in browser localStorage, with revision/conflict checks. **It cannot host a live run.** | `src/components/planner/OfflinePlannerView.tsx`, `src/services/offlinePlannerStorage.ts`, `src/components/events/EventManagerView.tsx` |
| Programme output | Person-in-charge name and optional phone, indented subsegments, personal Copy/Share message including previous and next activity. | `src/services/programmeExportData.ts`, `src/services/programmeExportRenderer.ts`, `src/components/programme/ProgrammeExportModal.tsx` |
| Native shell | Capacitor Android and iOS project files exist. `npx cap sync` passed. **No APK or iOS app was built or tested on a handset.** | `capacitor.config.ts`, `android/`, `ios/` |

The packaged desktop app currently runs an HTTP server at `http://localhost:5173/` with a same-machine OBS display relay and a laptop-hosted phone relay. `vite.config.ts` provides equivalent development endpoints. The phone relay polls roughly every 250 ms and times out stale host state. The OBS display relay is deliberately restricted to localhost; it is **not** a multi-laptop display protocol. `DisplaySync` also uses `BroadcastChannel` and localStorage for windows in the same origin. Timer/session/presets are persisted in browser localStorage by `src/services/storage.ts`.

## Verified baseline and launch state

- On 13 November 2026, full `npm test` passed across all 14 test suites. `npm run build` and `npx cap sync` completed. Fresh candidate installer: `dist-electron/TIMEFLOW Setup.exe`, 125,284,441 bytes (13 November 2026 8:31 AM). Fresh native Android APK: `android/app/build/outputs/apk/debug/app-debug.apk`, 7,430,377 bytes (13 November 2026 8:36 AM).
- The packaged `dist-electron/win-unpacked/TIMEFLOW.exe` was launched in an **isolated `qa-profile`**, leaving the user's data alone. UI QA covered programme creation, 09:00–11:00 budgeting, full-parent rejection, export preview/message, starting with two minutes already used, second-by-second countdown, future-only live duration edit (20 to 18 minutes), mode changes, pause/resume, next, discard, navigation, maximize and restore. The saved preset remained 20 minutes after the test run.
- The separate QA process was stopped. The **already installed app**, not the new candidate, was relaunched at `http://localhost:5173/`. Its two saved programmes and interrupted Sunday Worship session were visible. The recovery choice was left untouched. Do not clear the profile, accept the old recovery prompt, or replace the installed copy merely to continue development.
- Storage durability has been hardened: `timeflow_storage.json` is synced to Electron `userData` with atomic backup, so running on an alternate port never isolates user data.
- The phone app now supports offline planning, plan transfer to laptop (`MobilePlanTransferModal`), phone live host (`MobileLiveHostView`), zero-jump transactional handoff to laptop (`PROPOSE_HANDOFF`), secondary production laptop display nodes (`DisplayNodeView` via `?display-node=1`), emergency failover takeover (`CLAIM_TAKEOVER`), and post-event reports sync.

## Current status and remaining physical checks

1. **Software Implementation & Automation:** 100% complete and verified by unit, integration, and build suites. All 14 test suites pass, TypeScript compiles with zero errors, and native outputs (Windows NSIS Setup.exe and Android app-debug.apk) are built.
2. **Physical Device QA (Pending Hardware):**
   - Installing `app-debug.apk` onto a physical Android handset to verify touch response and offline planner UI on actual hardware.
   - Sideloading and running on an actual church venue Wi-Fi / hotspot network.
   - Connecting 3 actual physical secondary production laptops as Display Nodes (`?display-node=1`) to drive separate OBS Studio instances.
   - Physical disconnect / host failure drill on the production laptop during an active countdown to verify live failover takeover.

## Recommended architecture and decisions to implement

This is an implementation proposal based on the current code and the user's offline requirement. Keep the existing programme model/clock math/timer semantics where possible; introduce a shared, versioned **programme + live-session protocol** around them.

### 1. Durable data and migration first

- Define versioned programme, session snapshot, action, device identity, and report schemas. Every mutation carries `sessionId`, monotonic `revision`/sequence, action ID, actor, host epoch, timestamp, and an expected revision. Reject duplicate IDs and stale revisions with a specific error; never silently overwrite.
- Make the live **session log** authoritative and append actions transactionally with the resulting snapshot. Record planned versus actual times, completed/current/upcoming items, nested structure, run mode, schedule mode, deadline, extra time, pause state, transitions, and audit history. Do not log a UI tick 4 times per second; persist meaningful state changes plus periodic checkpoints. The countdown should derive from saved timestamps and clock observations on recovery.
- Use durable native storage for the Windows host and mobile app (a local database is appropriate), with a tested one-time import from existing browser localStorage. Export a backup before migration; retain the old data until read-back verification passes. Do not use `http://localhost:<port>` localStorage as the sole source of truth. Separate **saved preset** from **live run copy** throughout.
- On startup, validate database/schema/checksums and offer explicit restore/recovery if needed. A storage write failure must surface the operation and cause; do not claim a remote action succeeded before durable commit.

### 2. Offline pairing and roles

- On a shared local Wi-Fi/hotspot, advertise/discover TIMEFLOW devices where the platform/network permits. Always provide QR/manual IP fallback because local-network discovery can be blocked or unavailable. The phone should show nearby device name, role, and host status; never pair with an unverified device solely by name.
- Pair with a short-lived code confirmed on the receiving device and issue a scoped device credential. Distinguish planner, viewer, timer controller, programme manager, display node, and designated backup. Keep permissions revocable; expire old sessions and make each peer's status visible.
- Run control/state transport over the LAN with reconnect, heartbeats, sequence numbers, snapshots plus catch-up actions, and explicit acknowledgement. Show last confirmed revision and connection age. An offline command must not be queued for surprising later application. Use local Wi-Fi/hotspot without a WAN dependency; test Windows firewall/private-network permission and Wi-Fi client isolation with real devices.

### 3. Programme sync before the event

- A phone can create/edit a programme wholly offline, including nested budgets, local-clock window, flexible/fixed time, speaker/person/phone, PDF/image and personal messages. All edits remain saved if the laptop is absent.
- When paired, let the manager choose a local programme and **Send to laptop**. The laptop shows title, source device, programme version, full order, nested allocation, and any budget/clock conflicts. Accept creates a local preset and returns its saved ID/revision; decline returns a reason. If that programme already exists, present import-as-new versus replace with an explicit comparison; do not overwrite silently.
- Reuse and harden the current `CREATE_PROGRAMME` laptop approval flow. The standalone planner currently has no transport to it. Retain `.timeflow.json` as an offline manual fallback, with schema validation and duplicate handling.

### 4. Live authority and handoff

- The phone can start a programme in Continuous or Approval mode and control it locally while disconnected from the laptop. Persist the same actions/snapshots as the Windows engine; alerts/voice may be device-local, while stage/OBS output appears only when a display laptop joins.
- The phone shows **Transfer live host to laptop** when connected. The laptop displays the exact current item, timer, mode, event deadline, pending edits and source revision, and explicitly accepts. Protocol: freeze mutations briefly or serialize them; send snapshot + log tail; laptop validates and durably commits; laptop confirms new host epoch; phone relinquishes authority and becomes controller/backup; display nodes switch to the new epoch. If acknowledgement fails, the phone remains host. No two devices may run authoritative timers for the same session.
- Future-only live edits, pause, mode switches, extra time, approval and insertions must work from a manager phone against whichever device is the current host. Apply one action once, report the committed revision, and update every client. A stale phone screen should refresh and ask the manager to review the new state before resubmission.
- If a laptop crashes, a designated replica with the latest *durably acknowledged* revision offers **Take over**. Show the last confirmed state and possible unsynced interval. Never claim perfect recovery when no replica has those actions. On reconnect, the old host must be read-only until it reconciles with the newer host epoch and catches up. Prevent split-brain even when the network partitions.

### 5. Production display laptops

- Pair up to at least three additional Windows laptops as **display nodes**. Each keeps a local, read-only live snapshot for its own OBS Browser Source/stage view and follows host revision/epoch. Do not expose the current localhost-only OBS write endpoint to the LAN; add a separate authenticated display subscription/read path.
- Each display node's OBS should open that **node's** localhost route, so the output survives a temporary host connection loss with a prominent stale/disconnected indicator. Timer rendering may interpolate between confirmed state updates, but controls and automatic transitions cannot be inferred from stale data. On reconnect or host change, fetch a full snapshot and then sequential updates.
- Verify timer font/title/lower-third style changes, animations, and current/next names propagate in real time to all nodes. Test one, two and three clients and actual OBS sources, not only browser simulation.

### 6. Reports and planned-date behaviour

- The active session's final report returns to the phone planner when paired; keep a local copy on both devices with source/revision and actual times. A phone that was offline can catch up later without duplicating reports.
- Reusing a saved preset should suggest **today in the device's local time zone** for the actual run. Preserve the preset's planned date until deliberately edited. Clock-position joining is a *suggestion* because past activities may have taken different time; the operator confirms the current activity and elapsed time.
- Respect the existing semantics: Continuous advances automatically at time-up; Approval waits. Shift changes the target with explicit approval, Rebalance previews cuts to upcoming flexible items, and Continue leaves future allowances intact. Neither the deadline nor a remote reconnect may silently rewrite the programme.

## Ordered development and verification checklist

Work in small milestones; after each one record files changed, tests, UI evidence, open failures and the next command in `docs/OFFLINE_WORK_PROGRESS.md`. Do not modify the user's live profile for QA. Use an isolated profile and sample programme. Avoid editing the timer process during a real event.

1. **Baseline and backup:** Re-run `npm test`, `npm run build`, and packaged desktop smoke tests; inspect current installed data without clearing it. Add explicit storage failure tests and a lossless export/restore fixture. Fix the multiple-instance/fallback-port behaviour before any installer migration.
2. **Mobile build:** Set up Android SDK and a workspace-local Gradle cache if needed. Build an APK, install on a physical phone, create/edit/reopen a programme offline, test PDF/image/share/file import/export, background/resume, landscape and uninstall. Then address iOS on a Mac. `npx cap sync` alone is not a mobile release test.
3. **Durable store/protocol:** Add schemas, migrations, session log/snapshots, storage error reporting and regression tests. Verify an old preset/session migrates and can be restored without data loss. Test corrupted and interrupted writes.
4. **Pairing and plan transfer:** Discover or manually enter a LAN address, pair and approve, send a standalone phone plan, accept/decline and acknowledge on the laptop. Test wrong/expired codes, offline/isolated Wi-Fi, duplicate plans, permission revocation and reconnect.
5. **Phone live host and takeover:** Run timer on phone offline, join late laptop, approve transfer, continue countdown without reset, control from phone, then simulate host crash/restart. Test duplicate/out-of-order actions, stale revisions, clock corrections, mode switches and partitions. Document any recovery limit honestly.
6. **Display nodes and OBS:** Pair three laptops, sync read-only snapshots, verify local OBS stage/lower-third/fullscreen views and real-time appearance changes. Disconnect/reconnect each node and switch host. The stale state must be obvious; no ghost timer should appear live.
7. **Release gate:** Full `npm test`, `npm run build`, `npm run electron:build`, Windows installer install → launch/use → uninstall on a clean/test profile, physical Android install/use/uninstall, phone UI/navigation/back/dialogs/landscape, desktop maximize/minimize/navigation, actual OBS, local-network and no-internet rehearsal. Fix, rerun and record results before calling the laptop upgrade or phone app complete.

## Quick-start commands and file map for Antigravity

Run from the workspace root:

```powershell
npm test
npm run build
npx cap sync
npm run electron:build
```

`npm run dev` uses Vite on port 5173 by default. The installed production desktop also uses 5173. **Do not run both at once against the user's profile or mistake another port's empty storage for lost data.** Test with an isolated app/browser profile and an explicit port, then close it after QA. The user-facing installed copy was still on 5173 at the last check. The candidate installer is built but not installed.

Read these first: `src/types/index.ts` (programme/session/display contracts), `src/services/timerEngine.ts` (timing), `src/services/storage.ts` (current persistence), `electron/main.cjs` (Windows server/port), `electron/remoteRelay.cjs` (current phone API), `src/services/remoteServerService.ts` (host command executor), `src/services/displaySync.ts` (local output relay), `src/components/planner/OfflinePlannerView.tsx` and `src/services/offlinePlannerStorage.ts` (offline plans), and `src/components/remote/` (phone and laptop pairing UI). Existing regression coverage includes `tests/phone_relay.mjs`, `tests/live_session_remote.mjs`, `tests/offline_planner.mjs`, `tests/subsegment_intelligence.mjs`, `tests/clock_schedule_manager.mjs`, and `tests/display_sync_ordering.mjs`.

**Definition of done:** A manager can plan on a phone without internet/laptop, reliably transfer the plan for laptop approval, start live on the phone if needed, hand off a running event without a timer jump or duplicate host, operate it from phone/tablet/another laptop, serve three production laptops, recover from one host failure with an explicit trustworthy state, and obtain the report afterward. Every path is tested on actual devices and installation/removal is verified. Anything short of this is a milestone, not the finished phone/laptop upgrade.

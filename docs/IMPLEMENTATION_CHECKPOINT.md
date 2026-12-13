# Clock schedule and phone manager implementation checkpoint

## 25 October 2026 — phone workflow and live start update

The current user request was implemented in the existing workspace. The development
server is running on `http://localhost:5188/` (HTTP 200 after its final restart).
This workspace is still not a Git repository; source and this checkpoint are the
resumable record. No saved programme was deleted. A brief live run of the user's
existing event was started and then discarded for UI QA; the saved event remained.
Temporary phone pairing was disabled and its QA phone was revoked afterward.

Implemented:

- Phone remote now has Timer, Controls, Live order, and Programs navigation.
  Show timer opens a large landscape timer with a CSS rotation fallback when the
  browser cannot lock orientation; Exit timer returns to the prior phone section.
- Programme-manager phones can create an order, assign people and durations,
  review it, and submit it to the laptop. The laptop Phone page shows the full
  proposed order and requires Approve & save or Decline. A banner appears in
  other laptop views while proposals wait. Final saved, declined, and failed
  results are visible on the laptop and phone. Proposals survive phone reload
  while pending and are cancelled if access expires, changes, or host changes.
- The laptop Live view has a confirmed Discard live event action. It clears only
  the active run and returns to Dashboard. The saved program remains.
- Start program now clearly offers Start normally, Use local-clock suggestion,
  or Choose an activity. A suggested position is reviewed and adjustable before
  launch. The first prompt is scrollable at shorter window heights.
- Relay validates the proposed structure before showing it to the operator,
  limits nesting/count, and reports host save failures instead of implying a
  rejected save succeeded.

Key files: `electron/remoteRelay.cjs`, `src/services/remoteServerService.ts`,
`src/components/remote/MobileRemoteControllerView.tsx`,
`src/components/remote/MobileProgrammeManager.tsx`,
`src/components/remote/PhoneHostPanel.tsx`,
`src/components/live/StartProgrammeDialog.tsx`,
`src/components/live/LiveControlRoom.tsx`, `src/App.tsx`, `src/index.css`,
and `tests/phone_relay.mjs`.

Verification after the final edits: `npm test` passed all suites; `npm run build`
passed TypeScript and Vite. Actual browser QA checked the start choice cards,
clock suggestion and edit fields, phone pairing and manager role, phone tabs,
new-program editor, fullscreen timer and exit, and live Discard confirmation,
cancel, and final return to Dashboard. `tests/phone_relay.mjs` exercises manager
permissions, malformed proposals, approve/reject, save failure reporting,
expired access, conflict detection, and concurrent phone commands.

Still needed for a release: verify landscape/fullscreen and phone control on a
physical handset over trusted Wi-Fi; run OBS and installer install/use/uninstall
checks as listed below. The browser QA phone was simulated on localhost.

Started 19 October 2026 after user approved docs/CLOCK_SCHEDULE_PHONE_PLAN.md.
Scope: implement the approved 11:00 target / optional 11:10 latest finish, clock budget,
confirmed late join, meaningful policies, future-only live edits, phone manager,
and phone programme export. Preserve existing saved events and active run data.

Current phase: clock/builder/start/live editor and explicit policy UI implemented;
phone manager relay, saved-draft editor and PDF/image generator wired. Tests were
extended for clock math, nested groups, stale live edits, phone roles, pre-run draft
saving, host confirmation and conflict rejection. Full npm test passed outside the
sandbox (localhost HTTP tests cannot bind inside the sandbox). Production npm run
build passed before the latest small edits; rerun before delivery. Browser QA on an
isolated localhost preview verified 9:00–11:00 gives a 2h budget, live future-edit
review/applied name/person without resetting countdown, Shift target applies without
changing activity allowance, laptop phone host page, and phone pairing route at
390px. The narrow live header clipped controls; fixed and must be rechecked.
During Vite hot-module edits to a running test event, a stale live component remained
visible while its engine instance was replaced. Added an explicit detach/reload
warning; production preview (no HMR) was opened separately.
The project directory is not a Git repository; track work here so it can resume.

Architecture facts: EventModel has free-form startTime but no end time. Builder has
fixed/flexible flags and a calculator, but starts that calculator at the sum already
assigned. Start dialog only accepts a manually entered activity/time. Schedule policy
buttons only set a stored label; recovery is a separate suggestion. Remote roles are
viewer/controller; existing controller can insert and set time but cannot reorder,
edit future items, manage a draft or export. Relay commands require a live session.

Final verification for this implementation turn: full npm test passed after all source
edits, npm run build passed, production preview reloaded on localhost:5188. Browser QA
checked laptop dashboard→Phone→Dashboard navigation at a narrow viewport and phone
pairing page at 390px; the newly added bottom-nav Phone control is reachable. Earlier
isolated browser QA checked the builder's 2h budget and live edit/Shift flow. Preview
server was left running on port 5188 for user review.

Open items for a release rehearsal: pair and exercise a physical phone on trusted
Wi-Fi (automated localhost relay tests passed, but no physical-phone test); run a
full service simulation with OBS and a changing local system clock; test install →
launch/use → uninstall on a clean Windows system before publishing an installer.
The approved plan's post-service "save revised live order as a new preset" is now
available on the completed run's History screen. A laptop clock correction warning
now preserves the running countdown and tells the operator to review the deadline;
tests cover forward and backward corrections. The current live edit changes only the
run, while saved-draft edits change the preset deliberately.
The existing Vite HMR flow can detach a running development preview during source
edits; the live screen now warns to reload/restore instead of showing a ghost timer.

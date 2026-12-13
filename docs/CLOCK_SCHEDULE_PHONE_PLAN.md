# TimeFlow clock, schedule and phone manager plan

Status: approved for implementation on 19 October 2026. Core clock budgeting,
late-start guidance, Shift/Continue/Rebalance, future-only live editing, phone
manager role, draft editing and phone PDF/image export are implemented. See
IMPLEMENTATION_CHECKPOINT.md for verification and remaining release rehearsal items.

## Intended experience

A programme can be given a date, an optional planned start clock time, an optional target end clock time and an optional latest acceptable end. With both planned times, TimeFlow derives the available duration. Existing programmes with neither clock time keep the current duration based workflow. The target end is a planning target: reaching it does not silently end the event or override Continuous or Approval progression.

The laptop remains the timer host. A paired phone with **Programme manager** permission can maintain the order, names, people in charge and future timings, and can generate a polished programme PDF or image from the phone. A pastor's **Timer controller** permission can remain narrower. The laptop operator grants and revokes these permissions.

## 1. Plan to a local clock window

In Programme Builder show **Planned start**, **Target end**, and optionally **Latest acceptable end**. Use the event date and local time zone; support an explicit next day end for an overnight event. Replace the present free form `Scheduled Time` with validated clock input. Keep old saved values readable and migrate valid ones when an event is edited.

The summary stays visible while editing: window length, fixed allocations, flexible allocations, unallocated time or overrun, and projected finish. A 9:00–11:00 window is 120 minutes. If fixed activities total 50 minutes, the available flexible pool is 70 minutes. The existing calculator can distribute those 70 minutes equally or proportionally, with a preview and an explicit **Apply allocation** action. Editing an activity immediately updates the summary, but does not unexpectedly change other durations.

The summary must count executable leaf activities and transitions once, not a parent group plus its children. Respect child group allowances and optional minimum and maximum durations. If fixed time alone exceeds the window, show the exact shortfall and block automatic distribution; never turn a negative result into a misleading zero. A target end without a planned start cannot define the original programme length. It can define the time available when a live event is started.

The programme exporter should take its default start from the saved event rather than requesting a second, independent time. A phone generated PDF or image uses the same calculation and shows date, event, start/end slots, activity, duration and person in charge.

## 2. Join a service already in progress

On Start, offer **Use clock to suggest my place** when a planned start exists. Compare the laptop's current local time with the planned start, then walk the planned leaf durations to suggest the current activity and estimated time already used. Show earlier items as **before tracking**. The operator must confirm the suggestion or select the actual activity and its actual start time. The timer begins with the confirmed remainder; the saved preset stays intact.

Example: Prayer is 9:00–9:05 and Praise is 9:05–9:25. At 9:15, the planned position is Praise, 10 minutes used. If Prayer actually ended at 9:12, Praise has used only 3 minutes. TimeFlow must show its estimate as a suggestion, not record 10 minutes as a measured fact. When no planned start exists, an end time and the present clock can show how much time remains for the whole event, but cannot identify the current activity. The operator selects it.

If the service begins before the planned start, do not use a negative elapsed time to skip or fast forward. Ask whether to begin the first activity now, or enter the actual activity and its start clock time. A change to Windows time or time zone while live should trigger a warning and a new deadline preview, not an automatic timer jump.

## 3. Make the schedule choices meaningful

These choices concern the **whole event's projected end**. They are separate from Continuous/Approval, which controls whether an expired activity advances automatically.

| Choice | Proposed action |
| --- | --- |
| **Continue / Keep plan** | Leave current and future allowances as they are. Show the new projected finish and lateness against the target. No durations or target are changed. |
| **Shift / Move target** | Keep allowances, but explicitly approve a revised target end, up to the latest acceptable end if one was entered. Show the old and new target in the audit log. Do not quietly spend the event allowance. |
| **Rebalance / Fit target** | Calculate how much must be recovered to reach the selected target. Preview exact proposed cuts to *upcoming flexible* activities, respecting minimums and group bounds. Leave completed, current and fixed activities alone. Apply only after manager approval. Show any shortfall that cannot be recovered. |

An event wide 10 minute late allowance (for example target 11:00, acceptable until 11:10) is different from granting an individual activity +5 minutes. If the plan cannot fit 11:00 but can fit 11:10, the UI must say so and ask which end to aim for.

Example at 9:40: suppose the current activity has 10 minutes left, upcoming fixed items total 50 minutes, and upcoming flexible items total 40 minutes. The projection is 100 minutes, ending 11:20. To hit 11:00 needs a 20 minute cut from the future flexible pool; to hit 11:10 needs a 10 minute cut. If those future items cannot safely give that much, show the residual delay rather than claiming the event is balanced.

Today the app stores the Shift/Continue/Rebalance selection, but selecting it alone does not compress or move the timetable. The recovery advisor is a separate approval step driven by calculated delay. The implementation should replace the ambiguous labels and connect each selection to the explicit action above. The schedule mode type, stored value and UI must be aligned, with migration for existing active sessions.

## 4. Correct wrong timings during a live event

Provide **Edit upcoming programme** on the laptop and on Programme manager phones. It edits the *live run copy*, so the event need not be cancelled or restarted. The current and completed activities are locked in this workflow. Permit upcoming activity title, person in charge, duration, fixed/flexible flag, and order to be corrected. Permit a new activity to be inserted after the current activity; this already exists and will be included in the unified editor. Permit an upcoming item to be removed with confirmation. For a nested group, validate parent allowance and preserve the group relationship.

Show a review screen before applying a batch: each old/new value, the new run order, event total, required recovery and projected finish. Apply the batch atomically. A failed validation must leave the live run unchanged and identify the item and reason. Record who made the change and when. Keep the original saved preset unchanged; after the service, offer a deliberate **Save this revised order as a new preset** action if it is wanted again.

Changing the present activity's countdown remains a separate, existing **Set remaining time** or **Extra time** action. That distinction prevents an edit to future items from resetting the timer in front of the congregation.

## 5. Make the phone useful to the event manager

Introduce phone capabilities **Viewer**, **Timer controller**, and **Programme manager**, with the manager permission granted from the laptop. The Programme manager can work before the event on a saved draft, and during the event on future items in the active run. The phone screen needs a clear **Plan**, **Live programme**, and **Generate order** area, with a compact timer visible throughout. Phone edits go through the laptop host as the single source of truth.

Programme manager actions: add an item, move an upcoming item within allowed group boundaries, change future durations and fixed/flexible flags, enter or correct people in charge, preview rebalance, and generate or download the order of programme. The draft workflow must allow names and people to be prepared from the phone without opening the laptop's builder. An active run's programme PDF must clearly say **Live revised order** and include its revision/time, because an older shared PDF will not update itself. Provide phone sharing where supported, with download as fallback.

Extend the existing relay with explicit allowed commands, permission checks, validation and a programme revision number. Commands carry the expected event/session and revision. If another phone or the laptop changed the schedule first, reject the stale edit with a visible conflict and refreshed preview. Acknowledge success only after the laptop has applied and published the new state. Keep the existing view only phones unable to change the programme. Disconnects must never queue an old edit for later surprise application.

The PDF and image renderer should be shared between laptop and phone rather than producing two different programme formats. Improve the exported layout with the TimeFlow mark, readable columns, grouped sections, page numbers and a complete last page. Show planned and revised slots accurately, including a possible next day ending.

## 6. Implementation sequence and verification

1. Add a pure clock window and budget calculation service; extend event/session data with optional start, target and acceptable end. Migrate legacy `startTime` and existing events without deadlines safely. Add unit tests for 9:00–11:00, midnight, fixed overflow, nested groups and exact rounding.
2. Add the live builder budget summary and allocation preview. Make exports consume the saved start clock. Verify equal, proportional and manual allocations with exact totals and clear failure when no flexible capacity remains.
3. Add the clock based Start suggestion, confirmation and deadline projection. Verify early, late, end only, overnight, manual clock change, restart recovery, Continuous and Approval modes. Preserve the distinction between estimated pretracking time and measured time in history.
4. Implement the three explicit schedule actions and a future only batch editor. Verify no completed/current item can change, no failed partial batch is saved, nested children remain valid, no alert is replayed, and projected finish updates on stage/OBS/phone.
5. Add phone manager permission and draft/live endpoints; then add phone editing, conflict handling and phone PDF/image export. Test simultaneous phones, revocation, offline/stale commands, role restrictions and laptop confirmation.
6. Run the existing full automated suite and build, then test the complete desktop and phone paths in a rehearsal: navigation, dialogs, back, maximize/minimize, background timing, stage and OBS updates, export sharing and recovery. Before shipping a Windows installer, test install, launch, use and uninstall on a clean machine.

## Decisions to confirm before implementation

1. Recommend **11:00 target, 11:10 latest acceptable end** for your 10 minute example. If you meant 10:50 instead, that is an earlier target and the required cuts are different.
2. Recommend that clock position always be a **suggestion requiring confirmation**, since earlier activities may have overrun or ended early.
3. Recommend that automatic Rebalance may change only *future flexible* activities. A manager can manually correct a wrong future fixed duration, with the correction logged.
4. Recommend that phone generated orders can come from both **saved drafts before the event** and the **current live revised order** during it.

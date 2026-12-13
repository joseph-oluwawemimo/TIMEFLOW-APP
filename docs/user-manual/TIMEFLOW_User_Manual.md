# TimeFlow User Manual

Version 1.5.0 | Edition 17 October 2026

This manual explains how to prepare a programme, run its activities, show the timer on a stage screen or broadcast, and let approved phones help control the event. It is written for church operators, ministers and production teams, and also applies to meetings, classes and conferences.

TimeFlow runs the live timer on the laptop. A stage display, OBS source and phone are views of that timer. Keep the laptop awake, connected to power and running TimeFlow throughout the programme.

Use the quick start for your first run. Read the phone and broadcast chapters before connecting those devices. The final chapters contain troubleshooting, operating checklists and current limitations.

**Before a real service:** rehearse one short programme on the actual laptop, sound system, phone network and OBS computer. Confirm the countdown, bell, voice, transition and approval controls before people depend on them.

## How to read the instructions

Bold text identifies a control or an important instruction. A sequence such as **Settings > Display & Desktop** means open Settings, then select Display & Desktop. Time entries such as 02:30 mean two minutes and thirty seconds, not a clock time. Programme export start times such as 17:00 are clock times in 24-hour format.

Examples use an imaginary church programme. Replace its names, durations and people with your own. A note about a limitation is an operating safeguard, not an instruction to repair the application.

Screenshots show demonstration programmes, not your live event. Values and temporary local ports are examples. Use the address displayed by your own app. Screenshot reference pages follow the relevant chapters; zoom in to inspect smaller controls. The rehearsal uses silent audio to avoid playing alerts while the guide is prepared.

---

# 1 Quick start for a first event

## Prepare a simple programme

1. Open TimeFlow on the laptop. Let the branded splash finish or choose **Skip**.
2. On Dashboard, choose **Create New Event**, or open **Programme Builder** from the sidebar.
3. Enter the **Event Title**, **Date**, **Scheduled Time** and optional **General Notes**.
4. Leave **Run Progression** on **Continuous** for automatic movement from one activity to the next. Choose Approval only when someone must approve each change.
5. Use **Add Segment** to create the activities. Enter a title, duration and optional person in charge for each one.
6. Under **General Event Sound & Voice Settings**, select Ringtone Only, Voice Only, Both or None. Test the bell and the chosen laptop voice before going live.
7. Choose **Save Programme**. Check the activity order and total duration. Generate a shareable programme if the participants need one.

## Start and operate

1. Choose **Start Live**, **Start Run** or **Save & Start Live**, depending on the screen you are using.
2. In the start dialog, select the first activity and leave **Time already used** at 00:00. If the event has already begun, use chapter 8 instead.
3. Check the countdown preview and choose **Start programme**.
4. In Live Control Room, verify the current title, remaining time, next activity and run mode.
5. Open **Stage Display** for the minister. For broadcasting or phones, follow chapters 14 and 16.
6. Use **Pause** and **Resume** when necessary. In Approval mode, use **Approve & Advance** at time up. In Continuous mode, the next activity starts automatically after its allowance and any granted grace.

At the end, review **Run History** and export a JSON backup. For a rehearsal, create a separate event named clearly as a test so its results are not confused with a real service.

# 2 Launching and preparing the laptop

## Open the appropriate version

For an installed Windows copy, launch the TimeFlow shortcut supplied with that installation. For this local project, **Launch-TIMEFLOW.bat** starts the development server and opens http://localhost:5173. Keep its terminal window open. If the browser opens before the server is ready, wait for the local address in the terminal, then reload.

For a technical operator, the explicit development command from the app folder is:

`npm run dev -- --host 0.0.0.0 --port 5173 --strictPort`

This requires the project's Node.js dependencies to be installed. Do not install or upgrade software immediately before a live event. A strict-port error means something already occupies port 5173; do not start a second unrelated timer to work around it.

## Prepare before the service

- Connect mains power and prevent the laptop from sleeping while in use. A lid closing can suspend the whole computer.
- Check the laptop clock and time zone. Stage clocks use the computer's local time; a phone shows its own local clock.
- Connect the intended speaker, HDMI display or audio interface. Play a test through the same output the audience will hear.
- Use the same browser profile and address each time. **localhost**, **127.0.0.1**, different ports and the desktop application can have separate saved data.
- Back up your programmes before an upgrade, migration, browser reset or data cleanup.
- Keep one main controller open. Open extra screens through the Stage Display, OBS output or paired phone routes.

An internet account is not needed for local timing or phone pairing. Internet access may be needed for downloading software, updates or voices that are not installed locally. Phone control still needs a working local network.

**Do not use a file URL:** opening the built HTML file directly is not equivalent to running TimeFlow's local server. OBS and phone features depend on that server.

# 3 Finding your way around

Hover over the desktop sidebar to reveal navigation names. Use the pin control to keep it expanded. Select **Use icon-only sidebar** to return to the compact arrangement. On a narrow screen, use the available navigation bar; not every desktop tool is a phone controller feature.

| Area | What to do there |
| --- | --- |
| Dashboard | Create an event, open saved programmes, duplicate templates and return to an interrupted event |
| Event Manager | Find, edit, start, duplicate, delete and organise saved events and templates |
| Programme Builder | Prepare the activity order, durations, people in charge and time-up behaviour |
| Live Control Room | Operate the current timer and make changes for this run |
| OBS Broadcast | Obtain source links and adjust live broadcast appearance |
| Phone Remote | Enable pairing and approve or revoke phones on the laptop |
| Run History | Review completed timing reports and operator actions |
| Stage Display | Open a separate audience-facing timer window |
| Microsoft Voice | Choose laptop voices, preview speech and manage recordings |
| Settings | Configure defaults, display profiles, audio, backup and desktop updates |

**Guided tour** or **Tour** opens the walkthrough where available. Tours and sample templates are training aids. They do not replace testing your own programme.

Navigation between normal pages does not mean the live event has finished. Check Live Control Room before starting another event or closing the app. Display windows are receivers, not extra independent timers.

In the installed desktop app, the title-bar buttons minimise, maximise or restore, and close the window. In a browser, those actions belong to the browser. Closing the main app or stopping its server interrupts the host; keeping an output window open does not keep the timer host running.

## Screen reference

![Dashboard and expanded sidebar showing Create New Event and the main navigation areas](screenshots/dashboard.jpg)

# 4 Saved events and reusable templates

Open **Event Manager** and choose **Saved Events**, **Event Templates** or **Previous Events**. Use search to locate a programme. Previous Events is a classification of saved programmes by date or previous use; **Run History** is the separate record of what actually happened during a run.

## Use an existing programme

1. Locate the event and expand **View activities** to inspect its run order.
2. Choose **Edit** to open its saved schedule in Programme Builder.
3. Make the required changes and choose **Save Programme**.
4. Choose **Start Live** when ready. Check the start dialog before starting.

Some activity lists include up and down arrows for rearranging saved items. Prefer Programme Builder for a full review, especially with nested activities. Editing a saved programme during a live run does not update the already-running copy; use the live tools for that.

## Create a template for recurring services

1. Prepare and save a programme, such as Sunday Service.
2. In Event Manager, choose **Save as Template**.
3. Enter a clear reusable name and confirm **Save Template**.
4. On the next occasion, open Event Templates and choose **Load Template**. This creates a fresh event copy and opens it for editing.
5. Set the new date, people and activity durations, then save the new event.

Loading a template leaves the original template intact. Editing the template itself changes that reusable master. Dashboard also offers **Duplicate** and **Run Template** or **Launch Demo** for the entries shown there.

**Duplicate** creates a separate event for adaptation. Rename it immediately so operators can distinguish the original and the copy. **Delete Event** and template deletion remove the selected saved item after confirmation. There is no ordinary undo button; export a backup first if it might be needed again. Deleting a timing report in Run History is a different action.

## Screen reference

![Event Templates is selected with Load Template Edit and Generate Programme controls on each template card](screenshots/event-manager.jpg)

# 5 Building activities and subactivities

In **Programme Builder**, enter the event details and choose Continuous or Approval. **Scheduled Time** is programme information, not a command to start the timer automatically at that clock time. The operator still starts the programme.

## Add and arrange items

1. Choose **Add Segment** for a programme activity, such as Prayer, Praise and Worship or Sermon.
2. Enter its title and duration in the displayed minute and second controls.
3. Enter **Person in charge** when you want that person shown on the generated programme.
4. Mark activities fixed or flexible as appropriate. Flexible activities can be considered by the recovery advisor; fixed activities are protected from its proposed reductions.
5. Use **Move Up** or **Move Down** to change order. Use **Delete Item** only after checking the confirmation.
6. Use **Add Transition** for a timed movement or changeover that must occupy its own place in the programme.

## Use a group with children

Choose **Add Nested Sub-Segment** on a parent item to divide it into smaller activities. For example, a 20-minute worship group may contain praise for 12 minutes and a hymn for 8 minutes. Expand or collapse the group to manage its children.

The parent is a container when it has children. The live timer executes its leaf activities in sequence; it does not run the parent allowance a second time. An unallocated part of the parent is not automatically timed as a spare activity. Use **Allocate Remaining** to create an explicit child for that time.

The builder prevents a child from exceeding the parent's available allowance and prevents a parent being reduced below its children. Read any adjustment notice and check the resulting total. If a group has no available time, increase its allowance before adding another child.

Open an item's **Time-up alert** control to select its action at 00:00. Chapter 18 explains how this interacts with the event-wide audio mode.

Choose **Save Programme** to keep the schedule or **Save & Start Live** to save and open the start dialog. **Discard** abandons edits after confirmation. Save deliberately before leaving; do not assume an unfinished builder draft has been backed up.

## Screen reference

![Programme details with title date scheduled time notes run progression and save controls](screenshots/builder-details.jpg)

![Timeline rows show the person in charge fixed or flexible status duration and item controls](screenshots/builder-timeline.jpg)

# 6 Calculating a time allocation

Use **Programme Builder > Calculate Time** after creating the actual activities. This is the recommended route because it supplies the programme's existing top-level items to the calculator.

## Balance a programme

1. Enter the **Total Duration** in minutes.
2. Click the lock beside any activity whose duration must stay fixed.
3. Set the fixed durations using the minute inputs. Decimal minutes represent fractions of a minute; 0.5 means 30 seconds.
4. Select **Distribute Equally**, **Proportional (Weighted)** or **Manual Distribution**.
5. Review Fixed Time, Remaining Time, each activity's Calculated Time and Total Allocated.
6. Choose **Apply Allocation to Events**, inspect the builder again, then **Save Programme**.

| Distribution | How to use it |
| --- | --- |
| Equal | Share the time left after fixed items equally between unlocked activities |
| Proportional | Give unlocked activities relative weights; a weight of 2 receives twice the share of a weight of 1 |
| Manual | Enter individual durations and check the total yourself |

**Example:** a 90-minute programme has 15 minutes of fixed items. The remaining 75 minutes shared equally across five flexible activities gives each 15 minutes. With weights 2, 1 and 2, a 75-minute pool becomes 30, 15 and 30 minutes.

Do not apply an allocation if fixed items already exceed the total. In Manual mode, the calculator does not make a mismatched total correct for you. Check seconds as well as the rounded total-minute summary.

**Important limitations:** applying the builder calculator updates matching existing top-level durations and their fixed or flexible status. It does not copy new calculator rows into the programme, remove programme items or reorder them. Create, delete and name activities in the builder. Allocate a group's children in the builder and check their allowances after recalculation.

The calculator shortcut on Event Manager does not reliably initialise from the selected event in this version. Do not rely on its sample rows as your event data. Open **Edit**, then use the builder's **Calculate Time** instead.

## Screen reference

![Calculator showing 112 total minutes 57 fixed minutes and 55 minutes shared between five unlocked activities](screenshots/time-calculator.jpg)

# 7 Continuous and Approval modes with extra time

| Situation | Continuous | Approval |
| --- | --- | --- |
| Activity allowance ends | Moves to the next activity automatically, after any granted grace is exhausted | Holds on the current activity for approval |
| Timer after expiry | Advances to the next countdown | Shows time up and counts overtime |
| Operator wants a break | Use Pause or Hold Programme | Use Pause or Hold Programme |
| Continue to the next item | Automatic or Next Activity | Approve and advance, or advance early |

Continuous is the normal default. Set the event's **Run Progression** in Programme Builder. **Settings > Timer > Default Run Mode** controls the default for new events; an existing event's own mode still matters.

Use the mode buttons in **Live Control Room** to change a running event. An approved phone controller can also switch modes. The change applies to the live run; it is not a permanent rewrite of the saved programme.

**Switching at time up:** changing from Approval to Continuous can advance immediately when the allowance and grace have already ended and the timer is running. If paused, check the next action before resuming. Switching to Approval before expiry prevents the automatic change at the end of the current allowance.

Grace is additional authorised time for the current activity. The laptop's quick grace buttons grant +1, +3 or +5 minutes, and a custom option is available. It can be granted before expiry or when time is already up. A grace phase is shown separately from the original allowance.

Approval overtime means time used while waiting after expiry. It is not the same thing as granting a new five-minute countdown. To give a definite fresh allowance after overtime, use **Custom extra time** or an approved phone's +time controls and verify the countdown shown.

Pausing freezes the timer; approval waiting does not. Pause does not stop audio already playing. Use **Stop audio** or **Stop Voice** for the relevant preview, or **Emergency Halt** to freeze the timer and silence live alerts immediately. Conclude a finished programme so its report is saved rather than leaving it in overtime.

## Screen reference

![Approval Mode selected when the activity reaches time up with the live programme tools above the timer](screenshots/approval-time-up.jpg)

# 8 Starting late or from a later activity

You can join a programme already in progress without changing its saved preset. Use the real activity and time remaining; do not restart the whole schedule from its first item just because the laptop arrived late.

## Join at the start of a run

1. Choose **Start Live** or **Start Run** on the saved programme.
2. In **Start from activity**, select the activity happening now. Nested groups appear as their runnable child activities.
3. Under **Time entry**, choose **Time already used** or **Time remaining**.
4. Enter minutes:seconds, such as 10:00 already used or 08:00 remaining.
5. Check **Countdown starts at**. Confirm the programme name and run mode.
6. Choose **Start programme**.

**Example:** Bible Study has an 18-minute first activity and the activity has already used ten minutes. Select that activity, choose Time already used and enter 10:00. The countdown starts at 08:00. The saved 18-minute preset remains unchanged.

If the event is already at activity three, select activity three. Earlier activities are marked as occurring before tracking began. They are not falsely reported as durations measured by TimeFlow.

At startup, remaining time cannot exceed the selected allowance. Start with a valid value, then use a live time extension if an increase is authorised. If the selected activity is already at zero or overtime, explicitly confirm the checkbox. Continuous advances; Approval waits. Alarms for time that elapsed before tracking are not replayed.

## Correct the activity during a run

Choose **Live programme > Start from activity**. Select the required item, choose already-used or remaining time, enter the value and confirm changing the live activity. This can also be done from an approved phone.

The dialog does not pause the timer. Pause first if the operator needs a quiet moment to establish the correct value. If the current activity changes while a dialog is open, close and reopen it; a stale dialog must not accidentally change the next activity.

Reports distinguish measured duration from a late-start offset. Manually supplied earlier time is useful schedule information, not proof that the app observed that time.

# 9 Operating Live Control Room

Keep this screen available to the laptop operator while the event is running. Confirm the current activity and run mode before pressing a time-changing control.

The main countdown shows the current allowance, grace or overtime state. Other panels show the event's running order, elapsed and remaining duration, expected finish and schedule health. **Current activity remaining** and **total programme remaining** are different quantities; do not describe one to a minister as the other.

## Everyday controls

- **Pause** stops the countdown at its present value. **Resume** continues it. Opening Settings or an editing dialog does not automatically pause it.
- **Next Activity** advances manually before the current activity has naturally finished. Check that the minister is ready before using it.
- **Approve & Advance** releases an expired activity in Approval mode. The extra waiting time is recorded.
- Quick **+1**, **+3** and **+5** controls on the laptop grant grace. The custom grace input accepts a chosen number of minutes.
- Use the live audio selector to choose Ringtone Only, Voice Only, Both or None, and the tone picker to change the ringing tone for this run.
- **Live programme** provides insertion, exact remaining time, custom extra time and joining another activity. These are explained in chapter 10.

The running order highlights the current item and distinguishes completed items and those before tracking began. Activity changes trigger the branded transition animation. The next timer continues while the animation plays; the video is not extra scheduled time. **Skip** dismisses the animation without skipping an activity. Its **Pause** control pauses the timer where offered. Reduced-motion or video failure can show the logo instead.

For a larger audience view, open **Stage Display**. Keep operator controls on the laptop rather than projecting Live Control Room.

**Avoid accidental shortcuts:** keyboard commands are active on the live screen when focus is outside an input, button, select, editable field or dialog. Click carefully after typing. Escape on the live control surface is an emergency stop, not a general instruction to dismiss everything. The shortcut reference is in chapter 27.

If the numbers stop updating, check whether the timer is paused or held before reloading. Do not launch another controller or start the same programme again as a first response.

## Screen reference

![Paused countdown with grace buttons Resume Next Activity and the event running order](screenshots/live-control.jpg)

# 10 Changing a programme while it runs

Open **Live programme** on the laptop or use the equivalent controls on an approved phone. All changes in this chapter affect only the current run. They do not save over the programme or template.

## Insert an unexpected activity

1. Choose **Insert activity**.
2. Select the current or an upcoming activity under **Insert beside**.
3. Choose before or after the selected activity.
4. Enter the new title, optional person in charge and duration, for example 04:00.
5. For insertion inside a group, explicitly allow its allowance to extend if needed. Existing activities are not silently shortened to make room.
6. Apply and check the new running order and expected finish.

Insertion cannot go before the currently executing activity or into the completed past. To place an item immediately after the current one, select the current activity and choose After. An inserted activity has a minimum one-second duration and a maximum of 24 hours.

## Set an exact countdown

Choose **Set remaining time**, enter a value such as 07:30, confirm the live change and apply. The result is the requested remaining time, not an instruction to add seven and a half minutes. A paused run stays paused. Zero requires confirmation and may cause Continuous to advance; never use zero merely to close the dialog.

## Grant a fresh additional allowance

Choose **Custom extra time** and enter the amount to add, such as 05:00. This is an addition, not an absolute remaining value. It can give a fresh allowance after overtime. Custom additions are limited to two hours per action; verify the displayed result after applying.

Use **Start from activity** to jump to the item actually happening and enter already-used or remaining time, as described in chapter 8.

**Before applying:** check the activity name, units and whether you meant Set remaining or Add time. The timer keeps running while the dialog is open. If the host reports that the activity changed, close and reopen the dialog rather than retrying the old request. After a phone action, wait for the laptop's confirmation before trying another action.

# 11 Schedule recovery and emergency controls

Schedule health compares the run's accounted elapsed time with planned progress. More than roughly 30 seconds behind is reported as behind; the corresponding ahead margin is also about 30 seconds. A late-start offset can be part of that comparison.

**Expected finish** is a projection based on time remaining now. It moves when you pause, grant time or change the programme. Scheduled Time is not a strict wall-clock deadline that forces the programme to stop.

## Recover a delay

1. Mark reducible activities flexible when building the programme.
2. If a **Recover** suggestion appears in Live Control Room, open it.
3. Read the **Schedule Recovery Advisor** proposal and inspect every proposed reduction.
4. Use **Approve & Apply Recovery** only if the shorter activities are acceptable.
5. Check the remaining running order and projected finish.

The advisor considers upcoming flexible leaf activities and retains at least a minute where its rules apply. It does not reduce fixed activities or make a cut merely because a suggestion is visible. Recovery can be partial if insufficient reducible time remains.

The **Shift**, **Continue** and **Rebalance** policy buttons record the selected schedule approach. In this version, selecting a policy is not itself an automatic timetable compression operation. Use an explicit recovery proposal or deliberate live adjustments, and inspect the resulting durations.

## Admin controls

Open **Admin Overrides & Emergency Controls** for these actions:

- **Hold Programme** freezes the programme with a hold state. Resume from the live controls when ready.
- **EMERGENCY HALT** stops timers and silences voice and ringing audio. It preserves a halted run rather than concluding it. Verify the current activity before resuming.
- **Restart Segment** resets the current activity's elapsed clock and restores its countdown; it does not restart the whole event. Confirm before using it.
- **Finish & Conclude Event** ends the event and generates final history records. Use it when the real programme has finished, even if planned activities remain.

These actions can change the meaning of the timing report. Review the operator action log afterward. Do not use restart as a way to hide overtime or use emergency halt as the normal end-of-service procedure.

## Screen reference

![Admin drawer containing Emergency Halt Hold Programme Finish and Conclude Event and Restart Segment](screenshots/admin-controls.jpg)

# 12 Showing the timer on a stage screen

Use the stage display for a minister, speaker or confidence monitor. It provides the current activity, a large countdown or overtime indication, local clock and next activity without the laptop operator's editing controls.

## Open and place it

1. Connect the projector or external monitor to the laptop.
2. Choose **Open Stage Display** from the sidebar. Allow the browser's popup if it is blocked.
3. Move that separate window to the intended screen. With Windows extended-desktop mode, the operator and minister can see different windows.
4. Click the display's full-screen control or press **F** on that presentation screen. If full-screen is refused, use the browser's full-screen command.
5. Start or resume the event from the main controller and check the live title and clock on the external screen.

The usual local route is `/?display=1` on the same origin as the controller. Use the app's button instead of manually substituting an old address or port. **Public Display Standby** means it is waiting for an active signal; it is not another Start button.

## Read the display correctly

Normal activity time is a countdown. Grace is an authorised extra allowance. In Approval mode, time up remains visible and overtime grows until the activity is advanced or given extra time. Paused and held states must not be read as a still-running countdown.

The local clock answers "What time is it now?" The activity countdown answers "How much of this activity remains?" Neither is automatically the total time left in the whole service. Use the event's remaining-duration information in Live Control Room when coordinating the overall programme.

Use **Display size & boldness** or **Settings > Display & Desktop** to make the timer easier to read. Select Presentation / projector rather than an OBS profile. Test long titles and an hour-length countdown at the actual screen resolution.

**Keep the host open:** closing this output is safe for the main timer, but closing the main controller or sleeping the laptop removes the live host. Never restart the event from an output window to fix an apparent display problem.

## Screen reference

![Stage display with a paused countdown a prominent local clock the current activity and the next activity](screenshots/stage-display.jpg)

# 13 Adjusting timer size and title size live

The four output profiles are independent. Enlarging the stage timer does not automatically enlarge an OBS lower third.

| Profile | Affects |
| --- | --- |
| Presentation / projector | The normal stage display |
| OBS full screen | The full-frame OBS timer output |
| OBS lower third | The timer and titles in the lower-third overlay |
| OBS timer only | The compact timer-only OBS source |

## Change typography

1. Open **Live programme > Display size & boldness**, **Settings > Display & Desktop**, or the appearance controls on **OBS Broadcast**.
2. Select the intended **Output**.
3. Adjust **Timer size** from 50 to 200 percent.
4. Choose **Timer boldness**. The available weights range from 400 Regular to 900 Heavy; the result depends on the font available to the output.
5. Adjust **Activity title size** and **Event title size** separately, each from 50 to 200 percent.
6. Use **Open actual output preview** and inspect the real output.

These appearance changes apply immediately and are stored independently for each output, including while paused. You do not need to restart the event. Closing the main Settings dialog without saving does not undo appearance slider changes that have already been applied live.

**Reset this output** restores the selected typography profile. It does not reset the whole programme, all four profiles or the separate lower-third layout choices.

For a long activity title, reduce its title scale before reducing the timer. If the timer has hours, leave room for the extra digits. A lower third is designed to remain within its available safe area; very large settings may be constrained to avoid running off screen. Check the composed OBS scene as well as TimeFlow's preview.

Do not use browser zoom as the only size setting. Zoom can affect operator controls and does not provide the same independent, synchronised output profile. For event-wide changes, use the live appearance controls.

# 14 Connecting TimeFlow to OBS

Use **OBS Broadcast** on the laptop. Its preview is the actual output inside a 1920 by 1080 frame. TimeFlow is the timer host; OBS receives the picture through a Browser Source.

## Add a browser source

1. Select the output you need: lower third, full screen or timer only. Stage output is also available for preview.
2. Choose **Copy source URL**. If clipboard copying fails, select and copy the displayed address manually.
3. In OBS on the same laptop, add a **Browser Source** to the required scene.
4. Paste the copied address. Set **Width 1920** and **Height 1080**.
5. Place the source above the camera or background where the overlay must appear.
6. Start a short rehearsal event and verify that seconds, activity changes and pause status update in OBS.

| Output | Usual route on the current local origin |
| --- | --- |
| Lower third | /?obs=lower-third |
| Full screen | /?obs=fullscreen |
| Timer only | /?obs=timer |
| Stage display | /?display=1 |

Use the complete URL shown by TimeFlow, including its actual port. Installed desktop builds can choose another free port if the preferred port is occupied. Do not keep a hard-coded old address after such a change.

The lower-third source uses a transparent canvas outside its panel. Full-screen output is designed to fill the frame. Timer-only output is a compact alternative. Choose the output that matches the scene instead of cropping away operator controls.

**Style changes are live:** keep the same lower-third source URL when switching presets or font settings. You should not need to replace its URL or refresh OBS for each style change.

The unpaired display relay is laptop-local. This is not a documented browser-source feed for OBS on another computer. Use OBS on the TimeFlow laptop for this workflow. A phone uses the paired remote system, not an OBS URL.

OBS does not become a backup timer host. Keep TimeFlow and its local server open. Bell and speech are played by the controller; capturing their sound in a broadcast requires the intended laptop audio capture in OBS, not merely adding the timer image.

## Screen reference

![OBS Broadcast shows the source URL Copy source URL Open output and live preset controls beside the actual preview](screenshots/obs-broadcast.jpg)

# 15 Styling an OBS lower third

In **OBS Broadcast**, select the lower-third output. Choose a style while watching the actual preview and the OBS scene.

| Style | Layout choice |
| --- | --- |
| Broadcast Banner | A broadcast-style information banner |
| Modern Pill | A compact rounded treatment |
| Church Service | A church programme presentation |
| Minimal Badge | A simpler compact badge |
| Stage Lower Bar | A broad stage-style lower bar |

## Position and simplify it

1. Choose a preset. It should update the existing source immediately.
2. Set **Position** to bottom-left, bottom-center, bottom-right, top-left or top-right.
3. Set **Width** between 40 and 95 percent of the output frame.
4. Adjust **Background opacity** from transparent to opaque. At zero, the background panel is transparent; text may still be visible.
5. Toggle **Event title**, **Activity title**, **Status**, **Time used** and **Border** to suit the broadcast.
6. Under Live display appearance, select **OBS lower third**, then set timer size, boldness and the two title sizes.

The **Timer Digits Format** selector in Settings offers Smart, Always MM:SS and Always HH:MM:SS for the lower-third timer. Smart uses hours when needed. Check the real output after saving this general setting.

Some older source links contain a preset query such as `&preset=broadcast`. That is not a reason to create five different Browser Sources. The current live configuration takes priority when available. Prefer the stable URL copied from OBS Broadcast.

**If the style appears unchanged:** check that the OBS source is actually the lower-third route, that it comes from the same TimeFlow host and port, and that another duplicate source is not covering it. Compare Open output with the built-in preview before using OBS refresh. A mismatched origin or port can make you view a different app instance.

Test the longest event title, longest activity title and an hour-format timer before the service. A style that fits a short rehearsal title may require smaller titles during the real programme. Do not make live readability decisions solely from a scaled-down preview.

## Screen reference

![Detail of the five preset buttons position width and opacity controls](screenshots/obs-broadcast.jpg#style-controls)

![Actual lower third in its time up state showing the activity name elapsed time and red overtime timer](screenshots/lower-third-output-full.jpg#overlay)

# 16 Pairing phones for ministers

The laptop controls access. Phones need the same trusted Wi-Fi network as the laptop, or a working laptop hotspot. Internet access is not required, but the network must allow devices to reach one another.

## Enable access on the laptop

1. Open **Phone Remote** on the laptop.
2. Choose **Enable phone access**.
3. Select the correct **Laptop network address** if several are listed. Prefer the active Wi-Fi or hotspot address, not an unused adapter.
4. Show the QR code or use **Copy phone link** to share it with trusted participants.
5. Keep this page available to review control requests.

## Connect a phone

1. Connect the phone to that Wi-Fi or hotspot.
2. Scan the QR code with the phone camera, or open the shared link in its browser.
3. Enter a recognisable **Your name / phone name**.
4. Enter the six-digit **Pairing code** if it was not filled by the QR link.
5. Tick **Request timer control** only if this phone should operate the timer.
6. Choose **Connect to programme**.

All newly paired phones begin with view-only access. On the laptop, choose **Approve control** beside the intended person to permit changes. Use **View only** to remove control while retaining the display, or **Revoke access** to disconnect that phone.

The pairing code lasts 15 minutes. **New pairing code** replaces the code for new pairings; it does not revoke already-paired phones. Paired access expires after eight hours. Up to 30 phones can be paired; repeated incorrect code attempts are limited.

Choose **Disable & revoke all** when the event ends or the network is no longer trusted. A server restart can also require fresh pairing.

**Security:** the phone link uses local HTTP, not an encrypted public internet control service. Treat the code and QR as access information. Do not post them publicly, forward the laptop port through your router or expose it on the internet. Check private-network firewall permission with the responsible technician rather than disabling all firewall protection.

## Screen reference

![Laptop pairing centre before enabling phone access with the paired phones and control requests area below](screenshots/phone-pairing-centre.jpg)

# 17 Monitoring and controlling from a phone

A connected phone shows the event title, current activity, remaining time, next activity, run mode, status and a local clock. Expand **Programme running order** to view activities and people in charge. Choose **Timer-only view** to simplify the screen; **Show controls** returns to the fuller layout.

The status must say **LIVE CONNECTED** before you trust it for live decisions. View-only phones can monitor but cannot change time. A control request remains view-only until approved on the laptop.

## Approved controller actions

- **Pause** and **Resume** control the same laptop timer.
- **Approve next activity** advances an expired Approval-mode activity.
- **Next activity** before expiry asks for confirmation because it ends the present slot early.
- **+1 min**, **+3 min** and **+5 min** add time. For example, a pastor can grant five additional minutes without reaching the laptop.
- **Set remaining time**, **Custom extra time**, **Insert activity** and **Start from activity** use the same run-only editing principles as the laptop tools.
- **Switch to Continuous** or **Switch to Approval** changes the live run mode. Switching to Continuous after expiry can advance immediately.
- Expand **Restart, skip or emergency stop** for exceptional controls. Restart refers to the current activity, not a fresh copy of the entire programme. Confirm the named activity before proceeding.

After a change, wait for **Laptop confirmed the change** or the displayed error. **Waiting for laptop confirmation** means the action is still pending. Do not repeatedly press +5 because the network is slow.

If another operator changes the activity while your dialog is open, your old request may be rejected. Read the new activity, reopen the dialog and decide again. This prevents a delayed command intended for Prayer from changing Sermon instead.

## If connection is lost

The screen shows **DISCONNECTED / STALE**, freezes at the last confirmed information and disables controls. The laptop timer continues independently. The phone reconnects automatically when it can; offline actions are not queued for later replay.

Refresh normally retains access in that browser tab. Closing the tab or browser can end that temporary access. If access is revoked or expired, pair again. Keep the phone screen awake during use and return to its browser after calls or screen locking; check LIVE CONNECTED again.

## Screen reference

![Phone sized rehearsal capture from 16 October showing a connected approved controller paused in Approval mode with extra time and live editing controls](screenshots/phone-controller.jpg)

# 18 Bells custom ringing tones and silence

TimeFlow includes the supplied hand-bell recording. Use the **Ringing tone** selection in the builder, live screen or **Settings > Alarm & Bells** to select or preview a tone. The full picker offers **Preview Bell**, **Add ringing tone** and **Stop audio** while playing; the compact live picker uses icons.

## Add a personal tone

1. Open the ringing-tone picker and choose its **plus** or add control.
2. Select a supported MP3, WAV, OGG or M4A audio file.
3. Keep the file at or below 2 MB. If it is larger, prepare a shorter or compressed copy outside TimeFlow.
4. Wait for validation. An unsupported or undecodable recording should show an error rather than being treated as a usable tone.
5. Select the imported tone and preview it through the actual laptop speaker or sound system.

Keep original audio files separately. Custom ringing tones are included in the JSON backup; microphone voice recordings are a different library and are not included in that backup. Set **Bell volume** under Settings > Alarm & Bells, choose **Save & Apply**, then preview again. Bell and voice have separate volume settings.

## Understand the audio controls

| Event audio mode | Intended output |
| --- | --- |
| Ringtone Only | Ringing tone without text-to-speech |
| Voice Only | Spoken time-up message without ringing tone |
| Both | Ringing tone and voice |
| None | No event bell or voice |

An individual activity's **Time Up Action** can further restrict it to Display Only, Sound Only, Voice Only or Sound + Voice. A per-item selection does not override an event-wide mute. Under Settings > Voice, enable **Speak at time-up and when the next activity starts** for automatic speech, then save. A zero bell or voice volume can also silence its channel.

This version focuses automatic audio on time up. It does not routinely play warning, grace or transition chimes. The branded video is muted. Start a short rehearsal and let the timer expire naturally to test automatic alerts, not only the preview button.

If there is no sound, check the event mode, activity action, audio settings, laptop volume, browser mute and the selected Windows output device. A browser may require a click or preview before allowing audio. Emergency halt stops ringing and speech immediately. Do not restart an activity merely to test a loud alert during a real service.

# 19 Choosing and testing the Microsoft voice

Open **Microsoft Voice** or **Settings > Voice**. TimeFlow uses voices exposed by the laptop's browser or Windows environment. It does not contain a trained copy of a particular person's voice.

## Select a voice

1. Use the preferred-voice picker to choose an available voice, or leave automatic selection if preferred.
2. Try the **Microsoft Nigerian**, **Microsoft Female** or **Microsoft Male** profile.
3. Use the test control and listen through the real sound system.
4. Adjust **Voice Volume** and **Speech Rate** or **Speech Speed**. A pace near 0.95x is a reasonable starting point; use listening tests to decide.
5. Save general Settings changes with the save control. Voice Studio's profile, volume, rate and explicit voice choices are saved as they are changed.

The Nigerian profile prefers Nigerian English when available and otherwise falls back to a suitable available English voice. A profile name does not mean a Nigerian or natural voice has been installed. If the desired voice is absent, have the laptop technician add a supported Windows voice and reopen or refresh TimeFlow, then test again. Browser and desktop voice lists can differ.

## Automatic time-up speech

The normal live message identifies the activity that ended. In Continuous mode it can also identify the next activity, for example: "Praise and Worship. Time is over. Hymn. Time is starting."

In Approval mode, the ending message is spoken when time is up; the next activity announcement follows the approved change. It is not intended to read the programme continually or repeat warnings throughout the countdown. Granting fresh time can create another genuine expiry later.

## Speak a manual announcement

In the studio's **Stage Announcement Generator**, enter the event or segment title, allocated minutes and audience instruction. Choose **Regenerate Text**, edit the script if needed, then **Speak Announcement**. Use **Stop Voice** to stop a preview.

This is a manual speech tool. Editing its script does not replace the timer's automatic brief time-up wording. Test pronunciation of local names; spell a manual script phonetically if necessary. Do not assume a cloud or internet-only voice will work offline without testing it on the same laptop.

# 20 Recording a custom voice

The studio can capture and play a person's recording. Recording a phrase is not AI voice training and does not let TimeFlow generate arbitrary new speech in that person's voice.

## Capture and save a recording

1. Open **Microsoft Voice > Record Custom Voice**.
2. Connect the microphone and choose **Start Recording**.
3. Allow microphone access when the browser or Windows asks. Speak a short phrase in a quiet room.
4. Choose **Stop Recording**. Check that Audio Captured appears.
5. Use **Play Back** and listen for clarity, clipping and room noise. Choose **Record Again** if needed.
6. Enter a **Recording Title**. The Trigger Assignment menu labels the intended use.
7. Choose **Save to My Recordings**.

Use **My Recordings Library** to play or stop a saved recording, or delete it after confirmation. Recordings stay in this local app or browser storage; they are not automatically shared to another laptop or cloud account.

The recorder requests browser echo cancellation, noise suppression and automatic gain where supported. This is not a substitute for clean recording conditions or professional audio processing. Keep your own original recordings outside the app.

**Current assignment limit:** the library exposes start, warning, time-up and custom labels, and an item can display Recorded Voice choices. The current builder does not provide a complete control to link a saved recording to a specific item's time-up recording ID. Selecting a library label alone does not connect it to the timer. Treat the library as manual playback unless a technician has explicitly configured and rehearsed the item linkage.

Automatic warning and ordinary start cues are not part of the normal time-up-only workflow. For dependable automatic speech, use the Microsoft voice route in chapter 19 rather than selecting Recorded Voice and expecting the library to attach itself.

**Backup warning:** the current JSON backup does not include this recording library. Do not clear browser data or migrate the laptop expecting those recordings to restore from the general backup. Obtain the speaker's permission before recording or distributing their voice. Voice cloning or a custom trained voice is not a delivered capability of this version.

# 21 Generating an order of programme

Use the **Generate Programme** control in Programme Builder or Event Manager to produce a document for ministers, speakers and organisers. It shows the activity order, duration and person in charge. Nested leaf activities follow their group order.

## Prepare and export

1. Check titles, people in charge and durations in the programme. Save the programme if the document should reflect the stored version.
2. Choose **Generate Programme** to open **Order of Programme Generator**.
3. Leave Programme start time blank for relative time slots, or enter a 24-hour clock time in **HH:MM**, such as 17:00.
4. Review every preview page. Use the previous and next page buttons for a longer programme.
5. Choose **Download PDF** for the complete paginated document.
6. Choose **Download image** for a PNG of the currently selected page. If there are several pages, download each required page separately.

The start time here is for the exported timetable. It does not schedule the live app to start automatically. A slot that passes midnight can carry a next-day indication.

**Example:** with 17:00 as the start, a ten-minute prayer occupies 17:00 to 17:10 and the following fifteen-minute praise activity starts at 17:10. Check transitions too; a timed changeover affects the subsequent slots.

Open the downloaded PDF or PNG before sending it. Check small names, page breaks and the last activity. Share the file through your usual messaging or email application; generating it does not send it automatically.

The PDF is rendered as images, so it is suitable for visual sharing and printing but is not an editable timetable or reliably selectable text. Keep the saved programme for future changes and regenerate the file after changes.

An exported programme is a static plan. It does not update on participants' phones during the service and does not give them remote-control permission. Use Phone Remote for a live timer. Live run-only insertions or time adjustments do not automatically rewrite a previously exported programme or the saved preset; regenerate an appropriate plan deliberately if the organisers need an updated document.

## Screen reference

![Order of Programme Generator with a 09 00 start time a page preview and PDF and image download buttons](screenshots/programme-export.jpg)

# 22 Reviewing completed runs

When the programme finishes naturally, or you use **Finish & Conclude Event**, TimeFlow creates a timing record in **Run History**. An interrupted active session is not the same as a completed report.

## Read a report

1. Open Run History.
2. Select the required entry under **Completed Runs**. Check the event name and start date.
3. Review planned duration, actual duration, total difference, grace granted and approval extra time.
4. Inspect each activity's planned and actual duration, difference, grace, approval extra and completion status.
5. Read **Operator Actions & Overrides Audit Trail** to understand restarts, live adjustments, mode changes and other exceptions.

| Measure | Meaning |
| --- | --- |
| Planned duration | The recorded planned allowance used for comparison |
| Actual duration | Time measured by TimeFlow during tracking |
| Difference | Accounted time compared with plan; positive values mean extra time |
| Grace granted | Extra time authorised for activities |
| Approval extra time | Time spent beyond expiry while awaiting approval |
| Before tracking information | Earlier activity or elapsed information supplied when joining late |

If a run was joined late, read its late-start offset and Before tracking notes. The report can include supplied elapsed time in schedule comparison while showing actual measured duration separately. Do not present imported time as something TimeFlow independently observed.

Live insertions and changes belong to that run and can appear in its record without changing the saved template. Review audit entries before comparing two runs that used different live allowances.

Use **Export JSON** to download the selected report's data for archiving or technical analysis. It is a report export, not the full backup of all programmes and settings. Use **Print Report** to open the print workflow; check print preview and page selection before printing or saving as PDF.

The trash control deletes the selected history entry after confirmation. Keep an exported report or full backup first if it must be retained. Deleting history does not mean you have deleted the reusable programme, and deleting a programme is not a substitute for managing reports.

# 23 Backups recovery and moving to another laptop

TimeFlow saves data locally. There is no automatic account-based cloud synchronisation. Browser profile, hostname, port and desktop application storage can separate one collection of data from another.

## Export a backup

1. Finish any editing and choose Save Programme where appropriate.
2. Open **Settings > Backup & Reset**.
3. Choose **Export JSON Backup**.
4. Locate the downloaded file and copy it to a second safe location. Keep a date in the filename.

The backup contains saved events and templates, history, settings, hotkeys and custom ringing tones. **It does not contain the active timer session or microphone voice recordings.** Keep original audio files separately. Export while the data is healthy, not only after a failure.

## Restore or migrate

1. On the destination, open the intended app address and browser profile.
2. Export its current backup first, even if you think it is empty.
3. Do not restore during a running event.
4. Choose **Restore from File** and select a trusted TimeFlow JSON backup.
5. On success the app reloads. Inspect events, templates, settings, reports and custom tones.
6. Test a short copy before relying on the restored configuration.

Restore replaces the collections supplied by the file; it is not a safe merge of two laptops' programmes. There is no built-in rollback button. A malformed or wrong JSON file may not be a usable TimeFlow backup even if its filename ends in .json.

## Resume an interruption

The app stores an active-session snapshot separately. If it offers an interrupted timer, choose **Resume Event** or the offered continue action to restore that run. Confirm the current item, remaining time, pause state and run mode. Discard or Start New removes that recovery route; do not choose it merely to close a prompt.

Recovery cannot make a sleeping or powered-off laptop continue delivering live output. After an interruption, establish what happened in the room and use Set remaining or Start from activity if necessary. Keep one controller; an old tab may need a few seconds to release its host lease before another can take over.

# 24 Settings desktop windows and updates

Open **Settings** from the sidebar or live controls. Most general settings take effect when you choose the save control. Live appearance sliders and lower-third preset changes apply immediately; they are exceptions to the usual save-and-close workflow.

| Settings tab | Main purpose |
| --- | --- |
| Timer | Default run progression and lower-third timer digits format |
| Voice | Preferred laptop voice, voice profile, time-up speech, volume and speed |
| Alarm & Bells | Ringing-tone import, preview and bell volume |
| OBS Broadcast | Broadcast integration and lower-third preset access |
| Display & Desktop | Independent live typography and branded animation preview |
| Hotkeys | Reference for the active shortcut assignments |
| Backup & Reset | Full JSON backup and restore |
| Updates & Version | Installed version and desktop update controls |

The keyboard list is a reference in this interface, not a full shortcut editing screen. Legacy settings or labels do not guarantee that old warning and start announcements are active; the normal timing workflow is time-up-only.

## Update an installed desktop copy

1. Conclude the service and export a fresh backup.
2. Open **Updates & Version** and check the installed version.
3. Choose **Check for Updates**.
4. If a release is available, use **Download Update** and wait for the downloaded status.
5. Choose **Restart & Apply Update Now** only when a restart is safe.
6. Relaunch, inspect the saved data and rehearse before the next event.

Browser and development builds do not perform packaged in-place updates. A development message saying up to date is not proof that the production update server was contacted. A failed check is not confirmation that no newer release exists.

Only use a **Set Feed URL** address supplied by the application's maintainer or your authorised technician. An update source can supply executable software. This version has updater controls, but a working published feed, a signed release and a tested installer must be confirmed for the particular deployment.

Minimising does not conclude a run. Closing or updating the main app interrupts its host. Keep the laptop awake.

## Screen reference

![System settings showing the Timer tab default mode controls and Save and Apply button](screenshots/settings-timer.jpg)

# 25 Worked examples for a church service

## A continuous Sunday service

Create Prayer for 5 minutes, Praise and Worship for 15, Hymn for 5, Sermon for 30 and Closing for 5. Choose Continuous and save. At the start, select Prayer with 00:00 already used. The programme moves through all five activities. Use a separate Stage Display for the minister and a view-only phone for monitoring.

If the sermon needs five more minutes before expiry, grant +5 and confirm the new allowance or grace indicator. Tell the team that the expected finish may move. Do not assume a schedule policy button silently removes five minutes from another activity.

## Approval by a pastor

Pair the pastor's phone and choose Approve control on the laptop. Switch the run to Approval. At the end of Hymn, the phone shows that time is over. The pastor can grant extra time or choose Approve next activity. The laptop records approval extra time if the activity remains overtime while waiting.

If approval is no longer needed, the approved controller switches to Continuous. If the present item is already expired, expect an immediate change when running. Agree this with the minister first.

## Joining Bible Study late

The saved first activity allows 18 minutes. Ten minutes have already passed. Start the programme at that activity with 10:00 already used. Check that the preview is 08:00. If another activity is actually happening, select it instead; do not press Next repeatedly and create misleading observations of the earlier items.

## Adding an unscheduled testimony

While Praise is running, open Insert activity, choose After Praise, enter Testimony, person in charge and 04:00. Apply and verify the new order on both laptop and phone. The saved Sunday template stays unchanged. If this testimony should be in future services too, add it to a saved programme deliberately after the run.

## A network failure during a service

The phone displays DISCONNECTED / STALE. The laptop operator continues the event locally. Restore Wi-Fi or reopen the phone browser and wait for LIVE CONNECTED. Check the current time before sending a command. Do not repeat an earlier pending +5 command without checking whether it already took effect.

# 26 Troubleshooting by symptom

## The app will not open

For the local project, check that the terminal server is still running and note its actual address. Reload after it reports ready. Do not open index.html directly. For a port-in-use error, identify the existing TimeFlow instance before starting another. Use the intended browser profile and origin if saved events appear missing.

## The timer appears frozen or jumps

Check Paused, Hold and Emergency Halt first. Then compare Live Control Room with the output. Keep the laptop awake and on power. A sleeping computer cannot produce smooth live updates. If only a receiver is stale, fix that connection rather than restarting the whole event. If recovery is offered after a host interruption, inspect its current item and time before resuming.

## The stage or OBS source is blank

Check that an event is active, the main controller is open and the local server is running. Open the same output through TimeFlow's **Open output** link. Verify the complete hostname, port and route. In OBS, check source visibility, source order and the 1920 by 1080 dimensions. A standby screen means no active timer signal, not a failure to install an OBS plugin. Browser output URLs do not require an OBS plugin.

## OBS styling does not change

Select the lower-third source, not full screen or timer only. Compare the actual TimeFlow preview with Open output. Make sure OBS uses the same app instance and port. Check for another source covering it. The live style should not require a new source URL. If a single source remains stale after the address is verified, refresh that source once and rehearse again.

## A phone cannot pair

Check same Wi-Fi or hotspot, correct laptop network address, Phone access enabled and a current six-digit code. A phone's localhost points to the phone, not to the laptop. Use the app's network link. Have a technician check private-network firewall access and guest-network client isolation. For repeated wrong-code attempts, wait for the limit to clear rather than repeatedly retrying.

## A phone can watch but cannot control

Approve its named entry on the laptop. Confirm LIVE CONNECTED and that a run is active. Wait for any pending command. Expired or revoked access needs fresh pairing. A stale-activity error means the named activity changed; reopen the action and review it before applying again.

# 27 Operating checklist and keyboard reference

## Before the event

- Check the programme name, date, order, durations, people and total.
- Save it and export a backup. Keep original audio files separately.
- Confirm Continuous or Approval with the responsible minister.
- Test natural expiry, grace, pause, approval and the next activity on a rehearsal copy.
- Test bell and voice through the actual sound system.
- Confirm the external display, OBS source and longest titles.
- Pair only trusted phones and approve only the required controllers.
- Connect power, prevent laptop sleep and verify clocks and network.

## During and after the event

Monitor the current activity, whole-event remaining time and projected finish. Confirm the target before a live edit. Wait for remote acknowledgements. Conclude the event when finished, review its report, export a backup and disable phone access. Check report print preview before archiving a printed or PDF copy.

| Key on the live control surface | Action |
| --- | --- |
| Space | Pause or resume |
| Right Arrow | Advance to next activity |
| G | Grant five minutes of grace |
| + or = | Increase current allowance by one minute |
| - or underscore | Reduce current allowance by one minute |
| E | End the current activity early |
| R | Restart the current activity's elapsed clock |
| F | Toggle full screen |
| Escape | Emergency stop on the live control surface |

These are the default assignments. Check **Settings > Hotkeys** if restored data contains different letter assignments. Shortcuts do not operate normally while focus is in text entry, a button, select, editable content or a dialog. On the presentation screen, F controls presentation full screen and Escape may leave browser full screen; it is a different surface from Live Control Room.

**Shortcut safety:** a keyboard action may execute immediately without the confirmation offered by an onscreen admin button. Use visible controls during training. Do not use Escape habitually to navigate away from the live timer.

# 28 Limits and further fault checks

## Important limits of this version

- Local programmes are not automatically synchronised through an online account. A backup is a deliberate file export, not live cloud storage.
- General backups exclude active sessions and microphone voice recordings. Programme PDFs and images are static exports, not interactive timers.
- The current recorder does not train an AI voice. Automatic recorded-item assignment is incomplete in the builder.
- Use the builder calculator for matching existing top-level durations. Do not rely on the Event Manager shortcut or expect calculator-only new rows to become activities.
- Shift, Continue and Rebalance selectors do not by themselves compress a schedule. Apply an explicit recovery proposal or time change.
- The documented OBS source is local to the TimeFlow laptop. Paired phone control is a separate trusted-LAN feature, not a public internet remote service.
- Published updater availability and successful Windows installation or removal depend on the supplied release. Rehearse the installed release rather than assuming development testing covers its installer.

## More fault checks

**No bell or voice:** verify event mode, item Time Up Action, time-up speech enablement and the separate bell and voice volumes. Unmute browser and Windows audio, select the actual output device and preview after a user click. Select an available voice, not a profile name alone. Do not choose Recorded Voice expecting automatic linkage from a library label.

**Microphone will not record:** check browser microphone permission, Windows privacy permission, the connected microphone and whether the environment supports recording. Use the laptop's local app; a plain HTTP phone page is not a supported microphone studio workflow.

**Programme export is wrong:** confirm that you exported the intended saved or builder programme, not an earlier downloaded file. Use HH:MM for the export start clock. Review all pages; PNG exports only the selected page. Recreate a file after deliberate plan changes.

**Data appears missing:** return to the original browser profile, hostname and port before restoring anything. Do not clear site data as a first troubleshooting step. Export the current collection before a restore.

**A problem persists:** record the screen or component, exact error, app version, address and port, activity name, run mode, last action and whether the laptop timer still works. Keep a backup and report those details to your technician. Do not publish pairing codes or personal recordings with a support report.

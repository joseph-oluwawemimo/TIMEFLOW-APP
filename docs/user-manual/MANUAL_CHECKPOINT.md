# Manual generation checkpoint

Request: Create a complete how to use manual for the current TimeFlow app.
Edition: 17 October 2026, app package version 1.5.0.

Scope: Documentation only. Do not alter application code or live event data.

Source audit completed for navigation, builder, events, calculator, live controls,
timer engine, output configuration, phones, voice, recordings, exports, history,
storage and desktop updater controls. Existing local QA reports distinguish browser
verification from physical phone, OBS and installer field testing.

Important findings incorporated into the manual:
- JSON backup excludes the active session and voice recording library.
- Programme Builder is the documented calculator route. Event Manager's calculator
  is not reliably seeded with the selected event.
- Calculator applies matching existing top-level activity durations; it is not an
  activity creation, deletion, ordering or nested allocation tool.
- Recorded voice assignment is incomplete in the current builder.
- Shift, Continue and Rebalance are policy selectors, not automatic compression.
- Windows installer and production update feed availability are not asserted.

Deliverables: Verified PDF and editable Markdown source. Word output was dropped
because the authoritative bundled Windows runtime does not include LibreOffice;
the document skill forbids using the user's installed LibreOffice as a fallback.

Progress: Finished and verified. PDF skill operation marker succeeded once.
Do not run the marker again for this operation. The PDF has 30 pages, 28 chapters,
28 contents links and 28 verified chapter bookmarks. Every page was visually
inspected at a 1500-pixel page render. Later corrections were re-rendered; unchanged
page hashes were compared and every changed page was inspected again.

Final files:
- output/pdf/TIMEFLOW_User_Manual.pdf
- docs/user-manual/TIMEFLOW_User_Manual.md

Rebuild using bundled Python with docs/user-manual/build_manual.py.
QA details are in docs/user-manual/MANUAL_QA.md. All application source and event
data were left unchanged by this documentation request.

## Screenshot revision requested by the user

The user requested screenshots after the text-only edition was delivered.
This revision is finished and verified. The PDF edit-operation marker has succeeded once;
do not run another marker for this edit.

Actual UI captures are stored in docs/user-manual/screenshots. Demonstration
data uses separate localhost preview origins on ports 5186 and 5187. Main
localhost 5173 and its data have not been changed.

Capture issues identified during QA:
- Sandbox preview bound a port but did not answer HTTP. Restarted the verified
  screenshot-only process with approval; the preview then returned HTTP 200.
- In-app Browser screenshot clip offsets are not honoured. Replace affected
  captures with full screenshots; any focus crop must be a PDF viewport of the
  full image using measured DOM bounds, not an already truncated image.
- The Finish Event browser confirmation on demonstration tab 13 blocked its
  browser control calls. User was asked asynchronously to clear it. Continue
  remaining read-only screenshots in the other isolated preview; do not mutate
  main user data or weaken permissions to work around the confirmation.

Also correct menu names in prose to match actual UI: Alarm & Bells,
Display & Desktop, Backup & Reset, and the Settings Save & Apply control.

### Illustrated edition verification

Final output: output/pdf/TIMEFLOW_User_Manual_Illustrated.pdf.
The original 30-page PDF remains available unchanged. The builder now creates the
illustrated edition from the editable Markdown source.

Passed: 44 rendered pages inspected individually, 28 chapter links and bookmarks
verified, 15 unique genuine app screenshots placed in 16 figure references across
14 screen-reference pages. Captions identify the rehearsal and earlier phone-sized
capture. Two details use native PDF viewports of verified full screenshots.
Incorrect offset-clipped captures are not referenced in the manual.

Actual menu-name corrections listed above are applied. No application source,
main-origin data, installer or production deployment was changed for this revision.
Temporary preview servers on ports 5186 and 5187 were stopped after verifying their
exact Vite process command lines; the main app on port 5173 was not stopped.

The separate rehearsal tab's browser confirmation could not be dismissed through
the browser tool. The user was asked to clear it. This did not prevent delivery
because the final manual uses only previously verified captures. If still visible,
dismiss that rehearsal confirmation manually; do not conclude the main event.

Structural QA and all page renders: tmp/manual-screenshots-qa.
No application regression or installer testing is claimed for a documentation-only
revision. See MANUAL_QA.md for the complete artifact checks.

# Manual QA

Date: 17 October 2026
App package: 1.5.0
Scope: User documentation only. No application implementation changes, browser
storage mutations, installer actions or live event operations were performed.

## Content audit

The manual follows current controls and behaviour in these source areas:

- App routing, dashboard, Header and DesktopTitleBar: opening, navigation, tours,
  window behaviour and interrupted timer prompt.
- EventManagerView and ProgrammeBuilder: saved items, templates, nested groups,
  time-up actions, metadata, save and discard.
- TimeAllocationCalculatorModal, allocationCalculator and treeFlattener: fixed
  and flexible allocation, top-level application limits and executable leaves.
- LiveControlRoom, LiveProgrammeTools, LiveActionDialog, StartProgrammeDialog and
  timerEngine: timing modes, grace, late joining, insertion, exact remaining time,
  overrides, history and recovery.
- FullScreenPresentationView, DisplayAppearanceControls, ObsStudioView and output
  receivers: profiles, routes, live typography and lower-third controls.
- PhoneHostPanel, MobileRemoteControllerView and relay services: pairing,
  permissions, acknowledgements, disconnection behaviour and LAN restrictions.
- VoiceCommandStudio, speechEngine, RecordingService, RingingTonePicker and audio
  engine: installed voices, previews, manual recordings and tone imports.
- ProgrammeExportModal and export services: PDF, per-page PNG and timetable start.
- EventHistoryView, StorageService and SettingsModal: reporting, backup contents,
  restore replacement, settings and desktop updater availability.

Current limitations are identified rather than presented as working features:
Event Manager calculator initialisation, incomplete recorded voice assignment,
policy-only schedule selectors, backup exclusions, local OBS relay and installer
or production-feed prerequisites.

## Artifact checks

Passed:
- 30 Letter portrait pages; 28 numbered chapters in order.
- Stable chapter pagination across two build passes.
- 28 contents annotations and 28 bookmarks; bookmark target pages verified.
- Each page contains substantial text; no near-empty overflow pages.
- No leftover Markdown bold markup in extracted PDF text.
- All 30 rendered pages inspected for clipping, overlap, glyphs, table wrapping,
  readable type, footer placement and empty-page defects.
- First layout overflow in Settings chapter was corrected without shrinking type.
- Subsequent corrections re-rendered; pixel hashes of all unchanged pages match.
- Changed final pages 2, 9, 13 and 18 inspected again after final heading edits.
- Both final deliverables exist and are non-empty.

The PDF uses embedded Arial fonts and a supplied branding icon. Contents links,
bookmarks and page numbers make the long manual navigable. The Markdown file is
the editable source, not an editable PDF or Word document.

## Runtime notes

The authoritative bundled Windows runtime has ReportLab, Pillow, pypdf and native
Poppler. PyMuPDF is absent; no dependency was installed. Rendering used the bundled
Poppler pdftoppm executable instead. Poppler prints a non-fatal Symbol display-font
warning; all bullet characters, text and punctuation were visible in the inspected
output. Conversion exited successfully for all 30 pages.

No bundled Windows LibreOffice is supplied. No user's installed office suite was
used, and no unrendered DOCX was delivered. The final formats are PDF and Markdown.

Machine-readable structural results and page PNGs are under tmp/manual-qa. They
are QA intermediates, not user deliverables. The builder contains repeatable
structural regression assertions and fails with a specific error on a missing
font, asset, chapter, link, bookmark or unexpected pagination.

## Illustrated revision: screenshots added

Date: 17 October 2026. Final output:
output/pdf/TIMEFLOW_User_Manual_Illustrated.pdf (44 Letter portrait pages).
The checks above describe the original text-only edition, which remains preserved.

Passed for the illustrated edition:
- 15 unique genuine app screenshots, 16 figure references on 14 screenshot pages.
- Screens cover navigation, Event Manager, Programme Builder, calculator, Approval
  time-up state, live controls, admin controls, stage display, OBS setup and styling,
  actual lower-third output, phone pairing and controller, programme export and Settings.
- All referenced images exist and are embedded in the PDF. Incorrect offset-clipped
  captures are excluded. PDF-native viewports enlarge two details of full captures.
- The earlier phone-sized controller rehearsal is explicitly dated in its caption;
  no new physical phone or OBS application test is claimed by these screenshots.
- 28 chapters in order; stable pagination across two builds; 28 contents links and
  28 bookmarks with verified target pages.
- All 44 pages rendered successfully with bundled Poppler at a 1500-pixel page size
  and visually inspected individually for readable screenshots, captions, clipping,
  wrapping, overlap, glyphs, headers and footers. No blank overflow pages found.
- Menu names corrected to match actual UI: Alarm & Bells, Display & Desktop,
  Backup & Reset, OBS Broadcast and Save & Apply.

The bundled Poppler renderer still reported the non-fatal Symbol display-font
warning. Text and bullets were visible in the inspected pages; rendering exited 0.
Machine-readable results and page PNGs are in tmp/manual-screenshots-qa.

Capture isolation and limitations:
- Demonstration data and live actions used separate localhost preview origins on
  ports 5186 and 5187. The main app origin on 5173 and its event data were not changed.
- The initial sandbox preview did not answer HTTP despite binding. Its exact process
  was identified and replaced with an approved preview that returned HTTP 200.
- Browser screenshot clipping ignored x/y offsets. Full screenshots replaced the
  affected captures before publication; rejected files are not in the PDF.
- A Finish Event confirmation on the isolated rehearsal tab blocked further browser
  control calls. The user was asked asynchronously to dismiss it. Additional captures
  that could not be verified were omitted, not silently treated as successful.
- Both temporary preview servers were stopped after exact process verification.
  No main app server was stopped and no material files were deleted.

No application source changes, installation operations or full application regression
tests were performed for this screenshot/documentation revision. Artifact regression
assertions, complete page rendering and visual inspection were performed.

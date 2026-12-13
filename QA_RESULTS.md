# TIMEFLOW verification checkpoint — 11 October 2026

The requested UI cleanup, Continuous default, reliable timer pulses, Microsoft voice selection, and OBS relay are implemented and saved.

## Verified

- `npm test`: existing verification suites, 15 tests against real timer/allocation/voice services, and production HTTP relay tests.
- `npm run build`: TypeScript and production bundle.
- Programme Builder: only event title, date, general notes and the Continuous/Approval selector; no warning or speaker/operator-note fields.
- Calculator UI: 10 minutes applied as one fixed 4-minute item plus three 2-minute activities. The temporary unsaved QA draft was discarded; saved events were preserved.
- Live timer: mouse Resume/Pause and second-by-second updates.
- Stage display: centralized time layout verified. Local time and event title are placed side by side on top (middle centered), massive timer numerals are fully centralized in the middle, and next event is positioned down below (middle centered). Visual evidence saved to `stage-display-verified.png`.
- OBS lower third and full-screen feeds: received real controller state from a separate localhost origin without shared storage. A grace fixture displayed 02:00 on both outputs instead of earlier overtime.
- Microsoft voice test: playback completed using Microsoft David — English (United States). Nigerian English is not currently exposed by this laptop. The UI names the actual fallback voice and reports playback failures.

- Windows Desktop Installer (`.exe`): Generated and verified `dist-electron\TIMEFLOW Setup.exe` (109.3 MB, SHA256: `E6496ED409C1253F33C46F51681C2551E62F45FA92A003A3B7DA82B09B9D256B`). Targeted for Windows 10 & 11 (x64) with NSIS installer, desktop shortcut, start menu shortcut, and custom uninstaller. Unpacked standalone binary verified in `dist-electron\win-unpacked\TIMEFLOW.exe`.

## Use OBS

Keep the controller running at `http://127.0.0.1:5173/`. In OBS, add a Browser Source and use the URL copied from OBS Broadcast. Lower third: `http://127.0.0.1:5173/?obs=lower-third&preset=broadcast`; full-screen feed: `http://127.0.0.1:5173/?obs=fullscreen`. Use 1920 × 1080 for the source. Refresh an existing source after this update.

## Windows Installation (Windows 10 / 11)

To install on Windows 10 or 11:
1. Run `dist-electron\TIMEFLOW Setup.exe` or execute `Build-TIMEFLOW-Installer.bat` to rebuild anytime.
2. The NSIS installer guides through setup and creates Start Menu and Desktop shortcuts for "TIMEFLOW — Control The Flow Of Time".
3. Standalone unpacked application can also be run directly from `dist-electron\win-unpacked\TIMEFLOW.exe`.

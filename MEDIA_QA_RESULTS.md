# TIMEFLOW media and programme-generator QA — 14 October 2026

Implemented and verified locally:

- New dark-blue icon in shared branding, header/title bar, dashboard, stage/OBS/remote displays, favicon and Windows packaging icon.
- Supplied 1920 × 1080, four-second video used for startup and activity transitions. It is muted so it does not add unrelated audio to announcements. Autoplay failure is logged and uses a static logo fallback.
- Timer continues beneath the transition. A real four-item Continuous run finished at exactly 183 seconds, matching planned duration. Pause during the animation froze the next item at 01:00.
- Supplied hand-bell recording played successfully. Demo synthesized tones were replaced. The plus/upload control decoded and saved the supplied MPEG/MP3 recording, which persisted across refreshes in the isolated test origin.
- Spoken announcements use only the ending name/time-up and the next name/start. No opening chatter or repeated countdown warnings. Microsoft Zira playback completed at natural pitch with a 0.95 speaking rate. This browser exposes David, Mark and Zira; Nigerian/Neural Natural voices were not available.
- Person-in-charge fields saved correctly and exported in programme order.
- Start-time input corrected and verified at 09:00, 09:02, 09:07 and 09:10. Relative schedules and midnight rollover are covered by tests.
- PDF reopened successfully: one A4 page, PDF 1.4, no encryption or JavaScript, approximately 152 KB. Its rendered page was visually inspected without overlaps or clipping. PDF pages are high-resolution visual images. PNG download was also verified.
- Twenty-activity preview paginated into two pages; the last page showed rows 13–20 correctly.
- Hovering the sidebar now leaves the main controls at the same coordinates; pinning remains the deliberate layout-changing action. Navigation collapses an unpinned hover menu.
- Packaged HTTP server supports audio/video MIME, HEAD and byte ranges for video playback. The actual server handler passed tests for media delivery and invalid ranges.
- Full regression and production build passed. Regression includes 21 real-service tests, existing event-audio/approval accounting tests, programme/PDF structure tests and HTTP relay/media tests.

Testing used 127.0.0.1:5174 to protect the user's 127.0.0.1:5173 event data. Example records in that QA origin were retained. No user event, recording or file was deleted. The temporary test server was stopped after verification.

Native Windows installation/uninstallation and real OBS scene operation were not exercised. No installer was produced. Voice training is a researched future option, not a shipped capability; see CUSTOM_VOICE_RESEARCH.md.

## Asset edit record

The built-in image editor created src/assets/timeflow-icon-dark.png from the supplied 1213.png. The original supplied image was preserved. The ICO is a format-converted 256-pixel version of the edited icon.

Final image-edit prompt:

> Use case: precise-object-edit. Image 1 is the edit target: the supplied TIMEFLOW app icon. Change ONLY the bright blue background inside the rounded-square icon to a deeper dark royal blue, approximately #073B9B. Preserve the white clock circle, white clock hand, yellow hand, and flowing white/yellow arrow exactly in shape, proportion, placement and color. Keep the same square composition and rounded corners. Flat solid colors, crisp edges. No new text, no extra details, no shadows or gradients. Preserve transparent pixels outside the rounded-square silhouette. This is a high-fidelity background recolor of an existing logo, not a redesigned logo.

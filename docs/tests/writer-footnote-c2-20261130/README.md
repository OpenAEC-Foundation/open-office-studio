# C2 production Writer footnote insertion — bounded PASS

Application fe4796f778524115e3769fcb88059b0588684d52 /
tree51d9867740b7cafc461dd9729d336f4c52001d9b /2026.48.2.
One root-controlled local Windows headless Chromium151.0.7922.34 execution on
reviewed QA176f782590ba5dc51541633dddcb06480a5682b2 completed
2026-11-30 13:35:49–13:36:02UTC. Own child34952 exited0 without signal/timeout;
private browser contexts, BrowserServer and HTTP server closed normally.
Request SHA256033bf14529456b80a7d6ea34b457904300ca2c1f5ebd1efae608c2725e74c850.

## Actually exercised

The exact production-bundle `templates/nieuw.docx` fixture
(36568bytes/SHA256d9086d4aa437d814620135a6dffb06ff940a9dbf5c34a6589d537d9112c41f74)
was opened through the real file UI. Actual canvas/keyboard input typed
FN_BODY_C2, downloaded it, closed the context and imported those bytes into a
new isolated context for a second save: focus/input/save/reopen preflight.

References > Insert Footnote inserted FN_NOTE_C2. The actual Reload Document
warning was retained and Continue clicked. This operation deliberately reloads
the document and clears earlier Undo history. The accepted history check is a
subsequent ordinary body edit: type X, Undo/save FN_BODY_C2, Redo/save XFN_BODY_C2.
Closing that context and reopening the actual Redo download in a new context,
then typing R/saving, yields RXFN_BODY_C2 with the same footnote.

Independent Python stdlib ZIP/CRC/XML inspection of all6 original downloads
passes: exact body text, ID1 reference at the body-text end, unique standard
officeDocument relationship and content-type join to footnotes.xml, exact note
text, unique positive ID1 plus separator IDs-1/0, FootnoteText paragraph/style
and FootnoteReference/superscript on both marker runs. Neither marker run contains
ordinary text; ordinary body runs have no leaked reference style/superscript;
extra inline controls are rejected. Twelve recorded focus witnesses identify
the editable body input, with no dialog/other-story focus. No HTTP/WebSocket
attempt or page error occurred.

Three original PNGs were viewed. They show the real reload warning, the
superscript body reference and the RX body edit after reopen. The bottom-of-page
footnote area is outside these viewports; no screenshot proof of its layout is
claimed. Footnote text/join/style are established by the actual saved files.
Font substitution informational toasts are visible; this is no font/PDF/pagination
acceptance. No new Writer defect was found, so no issue was created or reopened.

## Source and input binding

Only the existing qualified complete C2 Suite output of
[run46416788828/a1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46416788828/attempts/1),
job141841428600/admin0902f087, artifact15378030808 was reused. Whole original ZIP:
115046597bytes/SHA256f58d73f6ee009a946d4f21c57bbcde888ad2a5ce879af6b0e68b420fe2507989.
The unchanged shared06ae verifier checked official source/job/attempt/artifact
metadata, original proof, full ZIP and all792 outputfiles/receipts/envelope
before actual input, and again checked the staged inventory after the cases.
All15 executed QA Git/file hashes match the actual request; normal supervisor
exit was inside its one absolute10minute allocation including cleanup.

The original overall joint FAIL and prior print XML-audit-pending flag remain
preserved. The separate full794-member build-output qualification is already
retained byte-identically under
`docs/tests/bookmarks-401-20261130/production-browser/build-output-qualification.json`,
SHA25634f2d67d3e9a27d0d8aca54cc8ed3a0c61d82f0bb458ebc504f3dd3e0e8e52dc.
This does not certify unrelated #27, C3, native installers or all Writer features.
No new build/download/source-engine bridge or product change was used.

## Preserved earlier boundaries

- Initial oracle preparation801 was rejected independently for wrong relationship
  Type and merged marker/text style leakage. Those QA faults were fixed with
  actual-C2 package-helper positives and rejecting controls. Raw review receipt
  is preserved in qa/footnote-c2-production/review-801-blocked.json. No app ran
  on801. The approved7def oracle has19 directed checks; focus correction adds
  five passive-witness guards, for22 Node checks plus2 reused actual-helper tests.
- Actual attempt1 on7def/request8fbee14d is retained separately in attempt-1 as
  FAIL before typing/notes/downloads: a tab-pane-scoped selector could not find
  the real document.body input portal. Cleanup passed and files[] stayed empty;
  no screenshot exists for that first boundary. The pinned production asset
  independently confirms the portal. No product issue follows from that failure.
- Root reviewed the small176f focus delta: real canvas click, passive editable
  body-input witness, Ctrl+Home before initial typing, no locator.focus/model
  setter. Original root review/receipt is retained in attempt-2. This separately
  authorized execution does not rewrite the first FAIL or the prior approvals.

`attempt-2/audit.py` is an offline reader of these retained artifacts only:
`python -B attempt-2/audit.py attempt-2` from this directory. It starts no app.
Browser save here means supported Save as/download and fresh-context reimport;
it is not native filesystem save or a fresh browser process. No endnotes, note
formatting settings, PDF, numbering families or Linux/macOS native acceptance.
No CUA/desktop recording session was started. Main/tags/releases are unchanged.

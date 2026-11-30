# Local production hosted integration — 30 November 2026

**PASS within the allocated Windows headless browser scope.** Application source
is exactly `7d34e682694dd5c9f4afaf525abd1627863e9883`, tree
`5a2a8a1008183a8c88ad7f7fcdbfba9fd211f064`, version 2026.48.2.
No application function, workflow, main, tag or release was changed.

Six isolated production frontends were built and tested sequentially: Suite,
Writer, Spreadsheet, Presentation, Email and Notition. Each has an original
source/tree/lock/builder receipt with all 786 output files; the consumer verified
the complete output inventory before and after testing. The actual page used
`/office/` under a private static server serving only those receipt-bound files,
with relative build base, no Vite dev entry and no Tauri property/bridge/stub.

The source-pinned unchanged `writer-proefbuild.mjs` produced every frontend.
Fonts, dictionaries and spelling came from existing private copies of qualifying
caches, with network disabled for asset preparation. No dependency install or
shared dependency mutation command, new Rust/kernel build or new asset download
was performed. Exact producer commands are in retained logs/orchestrator; the
app/source point and all seven changed production-file hashes are in the requests.

## Actual functional results

- Suite: 17 real DOCX/PPTX SaveAs/download checkpoints PASS. Both editors passed
  focus/type/save, browser-process close/reopen/type, Ctrl+Backspace word deletion,
  Undo/Redo, partial selection deleted once, another fresh-process reopen/save/type.
  Writer also retained the exact document while the private-feedback modal's native
  text field performed word deletion. A separate Python/ElementTree audit independently
  verified every downloaded ZIP, complete text, hash and no extra table/shape deletion.
- Chromium PIDs 7136 → 28836 → 20432 were distinct, and all browser.close calls
  completed. Both final synthetic screenshots were visually inspected. Existing
  font-substitution notices remain visible; this is not font/layout acceptance.
- Each of the six frontends exposed one actual feedback button and the correct
  product/version/Windows-browser context. Exact allowlisted JSON payload and
  private receipt UI passed. Each successful run made one **locally fulfilled
  mock** private-feedback POST. There were zero live POSTs, unexpected external
  requests or page errors. The original failed driver run contains one additional
  locally fulfilled mock POST; it did not send live feedback either.

## Preserved driver failure

The first Suite run is still FAIL: a Close selector matched both the modal X
and footer Close button. It stopped after the private mock succeeded. Its original
report/downloads/driver/request are retained unchanged. A small QA-only correction
scoped Close to the modal footer and added partial-case reporting for failures.
The new driver hash/request are recorded in `hosted-suite-driver-correction.json`.
No app criterion was loosened and the already valid production build was reused.

The successful Suite report SHA256 is
`d1318ba73104670aaae82d114de99a62a977d4cc9aaa309b960540fde8ccd626`.
The aggregate independent audit SHA256 is
`4bece82be8b8e8d01f9ae1db80eff4a3632996328628b5ebe0bda0d7fe1c0518`.
`proof.json` indexes every retained original byte. Full production output directories
remain privately at their receipt paths; those large outputs are not duplicated here.

## Limits and cleanup

Database was **not allocated and remains OPEN**. The six results are frontend
browser proofs, not signed installer, native Windows/Linux/macOS, real Option-key,
complete word-boundary/format coverage or native full-application quit acceptance.
The hosted route is a locally served production `/office/` build, not an operated
remote deployment/opaque iframe sandbox. Mock success proves the client contract,
not real inbox persistence, live backend privacy, CORS deployment or admin triage.
The package's installed browser registry metadata is retained; actual browser
version() was not independently recorded by this harness. No version is backfilled.

All finite build/test commands exited. All eight successful-run owned Chromium
PIDs were subsequently absent on Windows; each owned static server reported closed.
The first failed run's finally block also completed browser/server close, but did
not retain its browser PID list. No user GUI, CUA or recording session was started,
and no shared process was stopped. All execution finished well within the allocated
60-minute window. This evidence does not authorize main merge, tagging or publication.

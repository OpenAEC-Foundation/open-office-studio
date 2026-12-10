# Private A/B consumption plan — awaiting qualified artifacts

No replacement, app measurement, new build, installer or publication has been performed by this preparation. The original source proposal branch remains frozen at `ff0c63c3a1171a3a9b396e63ca99397d92507fed`. This separate preparation branch changes only research tooling/docs.

The integrator owns producer 48545014158/a1, source `1f5091b5ea4a83474818f915567e2ae2526b325c`, and will deliver the existing locally retained ZIP, build metadata and both WASM files after actual full-test/artifact/ABI qualification. This leaf chat performs no second artifact GET or producer dispatch.

## Existing baseline closure

Read-only inventory of `.local/writer-paste-diagnostic` found 1,081 files:

- Full closure SHA256: `7b1a8346971d5a28313c4ec2dee2d9aa86d8c7ee3c88c99f06a71e6d1f858839`.
- Non-WASM/frontend closure SHA256: `e06980385b852d8cb6606631082f52838fd8f050a5692630056a27fc609af435`.
- Unique edit asset `assets/docx_edit_bg-COoQ_Jvz.wasm`, 24,561,040 bytes, SHA256 `728af1f684e9a85119f375445a4904388d8cb52c0c41bd9c978f69cb3f105005`.
- Unique layout asset `assets/docx_layout_bg-CCX_Ok5e.wasm`, 4,372,978 bytes, SHA256 `51bd8fede50dd27a1619e8bcb709fbd51328395d6d3109011fac66a2aed51ec9`.

These are the existing research frontend and old application kernels, not a release or a claim that the new engine is installed. No independent normal application build has been run with new vendor kernels.

## Candidate isolation

After the integrator's qualification, `materializeKernelAB` may create a **new private `.local` output directory** copied from that exact baseline. Only the two qualified WASM payloads change; every filename, every other file and the complete frontend closure must remain equal. No repository vendor file, source metadata or installed app changes. Symlinked builds, a changed baseline, wrong producer/source, missing qualification, wrong payload hash/size, or an existing target cause refusal.

The private copy intentionally retains the baseline asset filenames. It is not distributable and must never be treated as a normal build/installable candidate. Each run launches a fresh browser/context and loopback origin; there is no reuse of an old browser cache. Both actual kernel SHA256 values, source metadata, a private candidate metadata object and all frontend/output hashes are recorded separately. A producer/ABI pass must come from the integrator's real receipt, never from helper timings or the qualification boolean alone.

`writer-kernel-ab.mjs --plan` only inventories the existing baseline and writes a new planning receipt. There is deliberately no CLI materialization or measurement command.

## Measurement and data checks

- Same canonical one-paragraph 7,579-character fixture, viewport, fonts, spelling and default worker/presentation route for A and B. No `offscreenReplay=0` or profiled input in the actual comparison.
- Actual three whole-document copy/doubling chords. Idle window stays free of saves, Undo/Redo, flushes or editor setters. Target final text is exactly 60,632 characters.
- Identical metadata instrumentation, fixed samples and screenshot timing records for both. New-final-page identity is checked before interpreting body pixels, so still-visible text from an old page cannot count as new glyph readiness.
- Independent ZIP/XML validation follows every accepted run. After the timed window, real keyboard Undo/Redo and browser Save As create separate 4×/8× outputs. The final result is reopened in a fresh context. These additional history/Save As steps are prepared but **NOT RUN** on this new harness yet.
- `audit-writer-paste-diagnostic.py` performs strict XML/ZIP checks and supporting dark/red pixel counts in the fixed body crop. Pixel counts are not OCR or functional acceptance; inspect the actual images before claiming the glyph delay improved.

Run one A/B pair first. If it succeeds and time permits, reverse the order for B/A; report individual observations rather than a universal speedup percentage. The harness supports `OOS_PASTE_BUILD_DIR`, `OOS_PASTE_MODES=default`, `OOS_PASTE_HISTORY=1`, `OOS_PASTE_MAX_MS=150000` and an explicit `OOS_PASTE_AB_DEADLINE_UTC`. It refuses to start unless the whole configured run fits before that deadline. Four runs have at most ten minutes of configured run clocks; stop on a functional or identity failure instead of retrying automatically.

Actual allocation must leave evidence and cleanup time before the **15:45 CET hard stop**, with no new measurements after the agreed 15:35 wind-down. No current engine artifact has been materialized or tested by this preparation. A genuine performance gain still requires the actual qualified candidate comparison; broader normal frontend/native/platform checks and a main PR remain the integrator's next decision. The other computer owns releases.

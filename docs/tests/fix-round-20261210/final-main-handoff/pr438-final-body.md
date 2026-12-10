Writer repeatedly scans complete text runs while resolving display lines for long paragraphs. This backports the existing upstream shared UTF-16 index implementation and adopts both kernels built from the pinned source with the existing note, math, field and story patches preserved.

Exact candidate: `06463900c679f0c2780006999f639f19dbdde215`, tree `1a641900267f261000bb933d31d55b801e47613c`, based on current main `9d58401a`. The eleven-path subset includes the source overlay, additive producer tests, two actual WASM files and backport evidence. Research tooling, private measurement workflows and #433/#435 are excluded.

Validation already completed:

- Independent source review and full patch application on the pinned archive.
- Actual Linux producer [48545014158](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48545014158): 127 Rust checks in 13 groups, including the four new index/resolver/note-label checks; no failures or ignored tests.
- Whole artifact hash/CRC/member validation and independent exact JS/WASM import/export checks for both binaries against pinned npm 0.5.1.
- Existing production-kernel Node probe opens, edits, saves and reopens sibling content controls using the new edit kernel. This is not native UI acceptance.

Independent integration review passed 29 checks on this exact eleven-path subset. The normal PR core check reproduced all nine generated files byte-for-byte, including both WASMs. The formats check and independent retained conversion/XML audit passed; the document matrix preserves its existing package-difference classification without a new regression. Current desktop checks on Windows, Linux and macOS and the normal browser checks on all three hosts, both `/` and `/office/`, succeeded on this source/tree.

Four actual controlled application runs (A/B then B/A) used identical private frontend bytes, changing only the two qualified kernels. Matched third-paste engine time fell from 7.716/7.552 seconds to 1.885/2.174 seconds (71–76% less). This is an instrumented local Chromium comparison, not a general native benchmark. The old runs still showed missing glyphs on the new final page in captures completed around 12.5/13.3 seconds; both new runs show those glyphs in captures completed around 8.1/8.9 seconds. Scheduled screenshot labels are not actual paint times. All twelve real DOCX outputs independently preserve exact final/Redo 60,632-character text and Undo 30,316-character text, with fresh-context reopen, actual loaded/reopened kernel hashes, full frontend graph verification and clean bounded process exit.

Application evidence: [four original runs and measurements](https://github.com/OpenAEC-Foundation/open-office-studio/tree/aad3400eda328b51248e9fdbe2c3940f50137519/docs/tests/writer-paste-performance-20261210/app-ab-allocation2). The first attempt failed before input on an inspector body-cache limit and remains retained; its observation-only transport correction was independently reviewed before the four new runs.

Platform limits remain explicit. Linux has current native Writer save/reopen smoke and independently retained DOCX XML evidence; the batch uses DOM focus/click and PID assertions, not a physical-input/normal-wait0 acceptance claim. Current macOS proves package identity and bounded open/reopen rendering; the development linker-stub signature still fails strict verification, and native edit/save/history/normal Command-Q is not accepted. The qualified Windows installer was installed after explicit PC availability; the bounded native input/UndoRedo/save/normalexit/newprocess-reopen comparison passed. Actual capture intervals differ, so no exact native latency or native71–76%ratio is established. No missing native or signing result is counted as PASS. The private A/B frontend retains old asset names and is not distributable; the normal platform builds are the actual candidate packages.

This merges the tested UTF-16 line-slicing improvement only. It does not close #366, #433, #435, or the unknown #403 cause, and does not claim that every remaining host/render delay is eliminated. #437 stays referenced for precise native-latency and remaining platform follow-up.

Integration review: [exact-source receipt](https://github.com/OpenAEC-Foundation/open-office-studio/blob/830abc0b43f83d2ec5620ff0d68e8c8ded7f0158/docs/reviews/2026-12-10-writer437-kernel-intake/review.json).

Refs #437. No release or publication is requested; the other computer remains release owner.

Final independent application data/source review: [all four actual runs](https://github.com/OpenAEC-Foundation/open-office-studio/blob/445cc2693c27f101b26c439e3a85c821f4983913/docs/tests/writer-paste-performance-20261210/ab-data-review/audit.json), SHA-256 e59504a22f3faf05b9e0027867be167af5a477bd49b98c57732dd57506475993. Merge readback: 588978d5, exact tested tree 1a641900.

Post-merge Windows native records: [functional comparison and limitations](https://github.com/OpenAEC-Foundation/open-office-studio/tree/44e7e2a3bd68bea45a3afda7f7a5e364a12e3797/docs/tests/writer-paste-performance-20261210/native-windows-comparison). Independent new-data audit: 6e54e6c8/bf359ca8. No additional application build or source change was made.

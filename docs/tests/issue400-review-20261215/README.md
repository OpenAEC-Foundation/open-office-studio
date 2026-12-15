# #400 current-main admission and recovery review — 15 December 2026

No remaining application defect was reproduced. The 27-level admission guard is already on main; this branch changes no product code and does not backport the kernel. Issue400 remains open.

- App: `e482327ef97da7eded8a8ae98698a02f729b9abe` / tree `1b617b6628191e19e6628a1b46ac9f809aafb502`, version 2026.50.2.
- QA: `48f3118b3ba9aa6dd6a5953e40e05be7e0f1b3b1`; the two existing regression files are byte-for-byte copies from 17c8edea, not a new fixture claimed as the original.
- Actual editing/layout WASM: `1db32dd8…` / `f561f484…`. Installed lock matches canonical `e33a6acf…`; working CRLF hashes are recorded separately.

## Actual focused results

Seven nesting tests and64 existing SDT/note/reference/field regressions pass in two bounded commands on Windows Node v24.24.0. DOCX/DOTX/DOCM depth 40 receives actionable admission refusal; converter is not called and input bytes are unchanged. The raw production-WASM route rejects depth 40 without a WASM trap and then edits, saves and reopens an ordinary document in a fresh document session of the same loaded module. Synthetic 0/26/27 controls retain text and all distinct IDs through two save/reopen cycles. These are engine/API results, not native or browser UI acceptance.

## Source and reuse limits

The package guard, shell opener, normal-browser regression script and core loader are byte-equal to ba7. The importer difference concerns ODF incomplete-inspection/copy policy. The actual kernels and source patch differ, so old10December results cannot certify the current kernels. All nine offered interface languages contain the refusal message. The 32 prepared language directories are not 32 active interface languages.

v2026.50.1 remains the first identified published mitigation from the preserved 10 December inventory, still public when checked today. Its kernels are older 728af/51bd. The current-version v2026.50.2 release query returned“release not found”; no current-kernel publication claim follows.

## Remaining acceptance gaps

1. The original 77c9 input and original control ZIP bytes are unavailable. Generated test inputs are explicitly different.
2. No normal Writer refusal→next-document editing/save/full-exit/new-process-reopen proof is available on actual 1db32/f561. Ordinary-document native proofs do not cover refusal first. The browser case is already implemented, but has not been rerun here.
3. Native Rust preview and dynamic standalone browser preview remain untested separately.

No new issue or product patch is justified by these observations. Any later UI/platform allocation belongs to integration. The historical 4364 failure, 10 December QA mistakes and mixed-run failure remain unchanged in fd468371.

## Evidence and cleanup

[result.json](result.json) records exact pins, AC-by-AC limits, canonical/working source hashes, current raw results and evidence SHA256 inventory. The two test commands completed normally; the child session and private middleware loader have explicit cleanup. No app, listening server, GUI, clipboard, recording, CUA, host, CI or frontend build was started. No shared process was touched.

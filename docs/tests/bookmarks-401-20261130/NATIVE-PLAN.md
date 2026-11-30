# Windows native #401 — pending fixed integration package

The user requested Windows bookmark navigation plus save/reopen on the next
combined build containing #401. This is the exclusive bookmark claim coordinated
with the integration chat; it does not overlap the ongoing C1 modifier tests.

The manifest is disabled, all package/source/allocation fields remain null.
No native job, installer download or app build is authorized by this preparation.
The future integration source must contain reviewed resolver blob
`8b1f64d2ae3c6f0ec6577b0c8f8c04ac2547af85`. Old P5, main55 and C1 pins are explicitly
rejected. The package is expected to be an unsigned Desktop CI build, never a
signed release claim. The existing official Office-only archive is reused once.

## Proposed one-host case

1. Verify exact source/tree/fix blob, selected successful producer attempt/job,
   completed package gates, artifact time window, full archive and original
   report hashes. Extract its only frozen regular NSIS member. Independently
   extract the x64 PE, install privately, compare payload and installed PE bytes,
   verify product version/app identifier and actual unsigned status.
2. Use the unchanged original failing fixture (SHA256
   `b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d`).
   Prove pointer/editor focus, Ctrl+G, actual one-key edit, direct Ctrl+S, normal
   full quit and a new PID/native creation time. Reopen the same saved bytes and
   remove the prefix through real keyboard input.
3. In the second lifetime, test body bookmarks by single-click/Escape,
   double-click and number. For each: insert one `X` at expected visible offset5,
   direct-save, exact independent XML checks, Undo/save, Redo/save and Undo/save.
   Test the cell target with the same one-key sequence. All other text and the
   table/9cells/bold control/paired bookmark structures must remain intact.
4. Insert `Z` at visible offset1, before the body target; prove live metadata moves5→6 and
   navigation/type/Undo uses offset6. Save, full normal quit, then third native
   PID/creation time. Verify the closed producer bytes and paired saved target
   range, navigate numerically again, insert `R` at exact saved offset6,
   save/Undo/resave and close normally.

The existing P/Z preflight/live edits are at offset1 rather than the collapsed
internal anchors at offset0. This avoids making their unspecified insertion
affinity a test criterion. End plus the independently known short-line length
selects offset1 through real arrow keys, avoiding the raw block embed at Home.
All five bookmark IDs/names/stories/paragraphs and exact ranges are checked;
the three untouched collapsed internal ranges must remain0..0. The source
contains no inline controls, so every tab/break/field/other control is rejected.
The two independent review counterexamples and moved/missing/duplicate ranges
have explicit rejecting tests; the eight already saved browser outputs remain
valid positive controls. No new native case or product change was added.

No engine/React setter, route interception, save override or automatic Save As
fallback. A real deviation preserves the untouched working DOCX, screenshot and
raw report and stops the case. One absolute ten-minute interaction deadline,
separate fixed sixty-second failure/cleanup budget, at most three process
lifetimes, twenty-five-minute job and no automatic retry. Only own isolated
runner/profile/processes/policy are touched. No user PC or recording session.

## Proven helper reuse and review

The wrapper is derived from the independently reviewed SaveAs wrapper on
`070bf0d1bf2364e3fd652f656dc5c28d390a1382`: the same package/report gates,
payload/installed identity, passive IPC receipts, CIM/CDP process ownership,
deadline abort, bounded failure observation and own cleanup. The deadline,
single-member ZIP and scoped WebView2 policy helpers are unchanged. The old
SaveAs arms are replaced by this single bookmark case, the old #388 ancestry
gate by an exact reviewed #401 source-blob gate, and unreviewed stale package
constants by the explicitly frozen future integration manifest. The wrapper
also verifies mandatory QA source blobs against its reviewed code commit before
any download. The manifest can only be enabled after independent code review
and integration's concrete package/host allocation.

Local contract/deadline tests run with Node explicitly (`*.check.mjs`), avoiding
the standard Vitest `*.test.mjs` discovery conflict. They prove guards, not native
functionality. Windows/Linux/macOS native fixed-package acceptance stays NOTRUN
until actual allocated executions. The completed browser evidence remains on
its separate original QA pin.

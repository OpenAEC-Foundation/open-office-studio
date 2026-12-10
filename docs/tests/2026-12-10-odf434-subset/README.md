# Isolated ODF #434 integration subset — 10 December 2026

Prepared from freshly fetched origin/main ba7df995, source pin2ffdec9d. Exactly17 product/test/fixture files were imported from reviewed C1 d4ae9aeb. All11 ODF product inputs remain byte-identical to e3b6c753. The converter/Rust/Tauri/storage/package/lock paths are identical across main, C1 and this subset.

IN: unknown-inspection destination protection,9importstrings,29focusedtests,two original regressionfixtures and the relevant quiet/native ODF tests. OUT: Writer433, issue435, serializer changes and all three general QA frameworks. The ordinary main PR workflow is retained; C1 manual QA-clock changes are excluded.

On this subset,93 targeted checks passed,15actual-adapter tests were explicitly skipped without a local Rustbinary; TypeScript passed. No native or installedpackage execution occurred on this new source. C1Windows #434 evidence remains source-bound C1 evidence with its recorded limits; it is not relabeled as a newpin nativepass.

**Not main-ready by this preparation alone.** Root owns independent review, normal PR checks/full combination on the new pin, and any final merge. This author created no PR, build, CIrun, host or main change. Refs #434.

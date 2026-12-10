# Independent #434 subset source/test review

**PASS — source/test review only; no material findings.** Reviewed immutable candidate `0be1dd258d75c10cc030fa4bc3d7ecc304bc0300`, tree `388f49ab8f8e81bbc7f34a009fbb5ee928d79ff1`, against main base `ba7df995831e25f3cce9d7881062e13718dbddc3`. This review is not an approval to publish or a replacement for applicable current PR/platform checks.

The full diff has exactly 17 selected product/test/fixture paths and seven provenance documents. The eleven product blobs equal author `e3b6c753`; all seventeen selected blobs equal C1 `d4ae9aeb`. Seventeen converter, Rust/Tauri, storage, package/lock, configuration and source-routing paths independently equal base, C1 and candidate. No Writer #433/#435, general QA runner, workflow or serializer delta is included.

Inspection keeps the 4 MiB limit before metadata decode, distinguishes unknown from known quiet metadata, rejects duplicate selected entries, validates UTF-8/root namespace, and returns unknown on read/parser failures. After successful conversion and package validation, unknown status selects an independent OOXML copy with an explicit warning. The existing reducer clears source token/fingerprint and remote Docs binding for `alsNieuw`; storage therefore chooses Save as. Known-loss handling, fully inspected quiet metadata, conversion failures and template independence remain covered. This is bounded ODF-loss inspection using the existing XML reader, not complete ODF schema validation or a promise to preserve every ODF feature.

The hash-bound candidate report contains **93 passed and 15 explicitly skipped** tests; it covers the metadata boundary and unknown destination policy, quiet/known-loss/template controls, encrypted-ODF routing, reducer/storage and relevant import regressions. The fifteen skips include actual Rust adapter cases without a local binary. TypeScript exit zero is author-reported in the candidate receipt, not rerun by this reviewer. The nine import-message deltas were read; relevant i18n tree identity allows reuse of the recorded author validation.

`check.cjs` independently checks exact Git blobs, canonical bytes/hashes, full path scope and all six receipt index entries, then runs the actual candidate inspector, actual XML parser and installed fflate for ten additional ODS/ODP counterchecks: UTF-8 BOM, DTD refusal, excessive nesting, foreign root namespace and oversized invalid UTF-8 rejection before decode. Only error-message translation is stubbed. The first reviewer-script run used the wrong report status name (`pending` instead of Vitest's actual `skipped`); it stopped before module counterchecks. That reviewer bookkeeping error was corrected without changing the candidate or its report.

Reproduce on an unchanged candidate checkout with its qualified existing node_modules:

```powershell
node docs/tests/2026-12-10-odf434-independent-review/check.cjs C:/path/to/exact/candidate
```

`checks.json` is the recorded successful independent run. No application build, browser/native input, converter execution, installer download, CI dispatch, main action or publication occurred in this review. Prior C1 Windows native copy evidence and Linux Rust-adapter results remain C1 evidence; they are not relabeled as this new source's native PASS. macOS native copy acceptance remains untested. The root integration coordinator owns applicable exact-head checks and the final main decision. No GUI/capture/helper resources were opened; all own commands ended.

# ODF inspection destination safety — #434

The importer now distinguishes a completed metadata inspection from an unknown result. If the ODS manifest or ODP styles part cannot be safely inspected, a successful conversion opens an independent XLSX/PPTX copy. The original path-token and fingerprint are cleared and the first save requires Save as. The existing 4 MiB limit and general ODF warning remain.

The local validation passed 82 targeted checks and TypeScript. The translation check passed for nine supported languages; its existing 23 unsupported-language-directory warnings are retained. The original two failing routing regressions and their exact small compressed fixtures are preserved, with new passing production-function checks. Quiet ODS/ODP, recognized charts/masters and editable-chart copy behavior are controls. OTS/OTP remain protected by the existing always-new template wrapper.

**Actual Rust acceptance remains open locally.** All15 adapter tests are explicitly skipped without OPENAEC_ODF_TEST_BIN. Two added adapter cases exercise both large and whitespace-equivalent small fixtures using the real existing Rust example when standard Linux CI supplies it. They retain actual source/output bytes and hashes. No actual overwrite or native UI acceptance is inferred from boundary stubs.

Product commit: e3b6c753c1a8bbc9a1aa7bd3e3338914856d9936, based on frozen ba7df995 / 2026.50.1. See result.json and source-inventory.json for exact bindings. Refs #434; no closure, release or main merge is authorized by this result.

## Native roundtrip fixture follow-up

The ordinary Presentation roundtrip fixture now includes an empty bounded ODF styles root and a text/xml manifest entry. Its original content, image, helper, edit/save/reopen actions and assertions remain unchanged. Missing-styles safety remains a separate passing unit control. The local adapter tests remain explicitly skipped without a binary; see native-fixture-followup.json.

## Quiet ODS format-fixture follow-up

The synthetic ordinary ODS/OTS ZIP in rekenbladformaten.test.ts now includes a small chart-free ODF manifest. All existing format/template/converter assertions are byte-identical. The original full combination failure remains preserved by raw path and whole SHA in spreadsheet-fixture-followup.json; only the affected file plus the29 ODF checks were rerun locally. Missing-metadata copy protection remains a separate passing control.

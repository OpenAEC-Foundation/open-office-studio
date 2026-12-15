# #448 extra automatic saved-value acceptance — 15 December 2026

**PASS for two new public-handler/WASM scenarios and 12 actual saved XLSX files.**
No new product defect was found. This is data/handler acceptance, not browser or
native keyboard delivery. The original 26 tests were not repeated.

## Fixed target

APP `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea`, tree
`c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb`, version 2026.50.2.
The handler, localized-input helper and production WASM exactly match product
`49c2b35559e1ea9d21d1bfa2cb0d54dfad34cc7d` and the qualified QA85 source pins.
This branch adds only one test file, an independent oracle with five negative
controls and these proof documents. No application, native batch, workflow,
version, SDK/vendor/Rust, main or release code changes.

## One new bounded case, both directions

Start with a synthetic workbook explicitly en-US or nl-NL, then invoke the actual
`vulSelectie` Ctrl+Enter handler with raw `1.234` for A1:A2. Save/reopen, change the
workbook region through the actual public `bewaarWerkmapregio` helper, save that
metadata-only change, and invoke the same handler/input again.

| Stage | en-US → nl-NL: A1=A2 | nl-NL → en-US: A1=A2 | Stored locale |
| --- | ---: | ---: | --- |
| initial fill/save | 1.234 | 1234 | starting locale |
| locale-only save | 1.234 | 1234 | new locale |
| subsequent fill/save | 1234 | 1.234 | new locale |
| Undo/save | 1.234 | 1234 | new locale |
| Redo/save | 1234 | 1.234 | new locale |
| fresh handle/save | 1234 | 1.234 | new locale |

This specifically checks that changing region does not reinterpret existing
numeric cells and that later raw input follows the new region, including the
separate Undo transaction. B1 remains `SUM(A1:A2,0.5)` with stored cache 2.968 or
2468.5; B2 remains `A1-A2` with cache 0. C1's untouched text sentinel is preserved.
Expected arithmetic is fixed independently, not derived from engine output.

## Stored bytes checked before recalculation can hide a bad cache

Every stage saves before the test reads values or reopens its bytes. The test
always parses that saved OOXML through xmldom/fflate and asserts numeric types,
nonempty actual values, exact formulas/caches and the hidden workbook-locale
name. Thus default Vitest execution checks actual serialized values even without
enabling disk proof output.

For this run, `OOS448_SAVE_PROOF` also persisted all 12 actual outputs before XML
assertions. A second independent Python standard-library oracle checks the exact
retained files: full ZIP CRC/unique members, XML, numeric Decimal values, formula
expressions/caches, hidden locale, populated cell set and the sentinel. It calls
no SDK, Office adapter or formula evaluator. Fresh-handle recalculation cannot
repair the retained first-save bytes. The independent oracle rejects five
mutants of an actual saved file: wrong numeric value, stale cache, changed formula,
wrong locale and text masquerading as a number.

## Actual checks and reproduction

- Only `src/rekenblad/ctrlenter-regiowissel.test.ts`: **2 passed, 0 failed/skipped**.
- Independent saved-file audit: **12/12 passed**; five actual-file mutants rejected.
- TypeScript `--noEmit`: exit 0. No application build or broad CI/test suite.
- Public handler/region helper delegate to actual WorkbookHandle/WASM. Only UI
  notifications and command availability are stubbed; parsing, edits, calculation,
  history and saving are real. All six handles are disposed in finally blocks.
- Existing xlsx 0.5.1 dependencies are reused after identical-lockfile verification;
  the checked-in production WASM and source hashes are in `receipt.json`.

Set `OOS448_SAVE_PROOF` to a **fresh output directory**, then run:

```text
node node_modules/vitest/vitest.mjs run src/rekenblad/ctrlenter-regiowissel.test.ts
python qa/448-persist-20261215/oracle.py PROOF_DIRECTORY
python qa/448-persist-20261215/oracle.checks.py PROOF_DIRECTORY
node node_modules/typescript/bin/tsc --noEmit
```

Proof writes are exclusive and never overwrite an older run. Actual outputs and
original machine-readable results are retained under `raw/`; their SHA values are
bound in `receipt.json`.

## Remaining limits and safe closure

Actual key delivery, focus/modifiers, native filesystem/dialog lifecycle, browser
routes `/` and `/office/`, and Windows/Linux/macOS native acceptance are not tested
here. No old UI/platform pass is borrowed. The existing #448 UI consumer/product
and Linux A2 triage/receipt branches remain fixed. The independent A2 reader's
scope was not duplicated; #403 and broader #59/#74 work were not taken on.
No issues, assignments, statuses or main were changed. No GUI, clipboard, capture,
host, CI, new build or download was started. Own pure test processes ended; no
persistent runtime resources remain. Wind-down 14:40, evidence/cleanup by 14:50,
hard stop 15:00 CET; no automatic resumption.

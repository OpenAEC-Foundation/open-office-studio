## Problem

Spreadsheet's Ctrl+Enter fill-selection path parses raw numeric input with a fixed Dutch parser before submitting an unlocalized edit. It therefore changes the value of `1.234` to `1234` even when the workbook is explicitly `en-US`. Ordinary locale-aware input in that same workbook yields `1.234`.

This is one bounded input-path defect under #59, related to the per-workbook region behavior delivered under #64 and the Ctrl+Enter shortcut under #19. It is not a request for Dutch function-name aliases or a different formula argument separator.

## Environment and independent reproduction

- Exact current main: `e482327ef97da7eded8a8ae98698a02f729b9abe`, version `2026.50.2`.
- Windows x64, Node/Vitest, actual checked-in Spreadsheet WASM and public WorkbookHandle API; no engine rebuild, GUI, native app or browser was run.
- Call the production `vulSelectie` function from `src/lint/rekenblad-toetsen.ts` against a real workbook handle. Its API adapter forwards edits directly to that handle; no calculation/model is mocked.
- Set the workbook region using the production `metBeginregio` helper to `en-US`, select A1:A2 and pass raw `1.234` to `vulSelectie`.
- Independently compare with `regionaleInvoer` on another handle opened from the same bytes. This ordinary input route returns numeric `1.234` in both cells; Ctrl+Enter's path returns numeric `1234`.
- The equivalent `nl-NL` control correctly produces `1234` on both paths. The original new regression fails only for the English region.

The keyboard-facing recipe is source-derived: in an en-US workbook select A1:A2, enter `1.234` in the input field, then Ctrl+Enter (Command+Enter on macOS). Physical shortcut delivery/focus is not independently reproduced in this report.

## Actual and expected

Actual: a shortcut-specific Dutch pre-conversion changes the raw input before the real workbook-region parser can interpret it. The wrong numeric value can then be persisted.

Expected: selection fill sends raw input through the same region-aware per-cell parsing contract as ordinary entry. Standard formula syntax and relative reference shifting remain unchanged.

## Bounded acceptance criteria

- [ ] Filling A1:A2 with `1.234` in en-US yields numeric 1.234 in both cells, not 1234; nl-NL still yields 1234.
- [ ] Dutch `12,5` remains numeric 12.5; the fill is one Undo step, Undo restores the prior cells and Redo restores the correct numbers.
- [ ] Exact saved XLSX XML contains canonical numeric values; a new workbook handle reopens those values unchanged.
- [ ] Filling a relative formula `=SUM(A1,2.5)` down two rows preserves canonical English/decimal-point/comma-argument syntax, adjusts the reference and recalculates after subsequent Dutch decimal input; saved caches agree.
- [ ] Existing guards and keyboard handling remain unchanged; no SDK/vendor/Rust build or whole-function-catalogue work.
- [ ] Integrator qualifies actual browser routes and Windows/Linux/macOS keyboard/focus/save/reopen on the next frozen candidate. Handler/core tests alone do not certify those platforms.

## Ownership, duplicates and scope

Implementation claim: `codex/issue59-formula-nl-20261215`, coordinated with the existing integration chat. No other Spreadsheet source files are claimed.

Open and closed searches for formula/decimal/SUM, Ctrl+Enter, Ctrl+locale, selection+regional and workbook+locale were checked. Relevant #59, #64, #19 and #3 descriptions were read. #64 covers ordinary/expanded entry, paste and filters, but does not describe this Ctrl+Enter-specific corruption; no concrete duplicate was found. Other Ctrl+Enter matches concern Writer headers and Email compose.

Keep parent #59 open for its wider function/iteration/corpus requirements. Historical closed issues are not reopened or relabelled by this report.

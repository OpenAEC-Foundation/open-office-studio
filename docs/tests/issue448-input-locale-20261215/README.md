# Ctrl+Enter input locale — #448, scoped follow-up to #59

One production adapter fix on exact fresh main `e482327ef97da7eded8a8ae98698a02f729b9abe`,
tree `1b617b6628191e19e6628a1b46ac9f809aafb502`, version 2026.50.2. The integration chat assigned this
scope exclusively; #443/#444/#447 and shared version/workflow/locale files are
untouched. This delivery belongs to the next intake, not the frozen #443/#444
candidate. Main is not merged or pushed by this work.

## Independently reproduced handler/core defect

With the same blank workbook explicitly marked en-US, ordinary `regionaleInvoer`
parses raw `1.234` as numeric 1.234. The production Ctrl+Enter function
`vulSelectie` first called the fixed Dutch `leesNederlands`, producing `1234`,
and sent an unlocalized `setCellInputs`. The new real-WASM regression failed on
this region mismatch before the fix; its nl-NL control passed. This is actual
production-handler/core reproduction, not a physical keyboard/browser/native
reproduction. The UI recipe in #448 is source-derived.

The 19 existing formula-notation/region-input tests already pass on the baseline.
English function names, decimal points and comma argument separators in formulas
are the documented interface contract, including Dutch UI. Dutch function aliases
and semicolon arguments are not introduced here.

## Change

`invoerVoorBereik` retains raw non-formula input; relative formula shifting is
unchanged. `vulSelectie` now submits it via the existing `regionaleInvoer` helper,
which sets `localized:true` so the production core uses the workbook region and
target cell format. The shortcut no longer applies its own Dutch conversion or
format override. One edit transaction preserves the existing Undo boundary.
No SDK, WASM, Rust, function catalogue, general parser, version, workflow or
translation change is included.

## Focused checks

| Check | Result |
| --- | --- |
| Existing formula notation + regional input baseline | 19 passed, 0 failed/skipped |
| New regression before fix | en-US fails; nl-NL control passes |
| First narrow repair with original shortcut/formula tests | 8 passed |
| Final shortcut, formula notation, regional input + new regressions | 26 passed, 0 failed/skipped |
| TypeScript `--noEmit` | exit 0 |

Tests use the public WorkbookHandle API with the actual checked-in production
WASM. The thin API adapter forwards directly to that real handle; it does not
mock computation or edit outcomes. The existing installation is reused through
a local node_modules junction after verifying an identical lockfile and xlsx
0.5.1. No dependency install or new build was performed.

The new regressions verify en-US `1.234` → 1.234, nl-NL `1.234` → 1234,
and nl-NL `12,5` → 12.5 for both selected cells. They compare ordinary entry,
check one Undo step, empty cells after Undo, Redo, actual numeric XML values
before reopen, then values in a new workbook handle.

A separate formula control fills Dutch `1,5`, then fills `=SUM(A1,2.5)` down two
rows. Actual saved XML contains SUM(A1,2.5)/SUM(A2,2.5) with caches 4; a new handle
reopens the formulas unchanged. Subsequent Dutch `2,5` inputs produce saved
caches 5. Expectations are fixed arithmetic values, not copied from the engine's
previous output. Original failure and later results are preserved separately in
`raw/`; no failure is overwritten or reclassified.

Reproduce the focused set from the repository root:

```sh
node node_modules/vitest/vitest.mjs run src/lint/rekenblad-invoerregio.test.ts src/lint/rekenblad-toetsen.test.ts src/rekenblad/formulenotatie.test.ts src/rekenblad/regionale-invoer.test.ts
node node_modules/typescript/bin/tsc --noEmit
```

## Issue and acceptance limits

Open and closed duplicate searches and descriptions of #59/#64/#19/#3 were
read before registering [#448](https://github.com/OpenAEC-Foundation/open-office-studio/issues/448).
Specific Ctrl+Enter and workbook-locale searches are retained. The other
Ctrl+Enter matches are unrelated Writer/Email problems. Existing issue priorities,
statuses and assignments are unchanged; parent #59 remains open.

No local GUI, clipboard, screen capture, browser server, app or native host was
started. No CI, build, Office package download or new research agent was started.
The focused Windows Node/WASM tests do not certify actual Windows, Linux,
macOS shortcut focus/input or supported browser routes `/` and `/office/`.
Those checks must use the next coordinator-frozen candidate and existing owners;
no old platform result is borrowed. Full independent function coverage,
iteration, array/dynamic-range and broader #59 corpus acceptance remain outside
this one fix. #74 is not taken on.

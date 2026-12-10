# Spreadsheet Paste Special browser QA — disabled

Exclusive scope: #20's **values, formulas, formats and transpose**, within one
Spreadsheet document. No product files are changed. Current preparation source:
`ba7df995831e25f3cce9d7881062e13718dbddc3`, tree
`a7c901fc4462c70667e40012f157b606eccea3c0`, version 2026.50.1.

**Product/browser result: NOTRUN.** Only source/oracle/driver controls have run.
The integrator freezes the combined candidate, builds its production frontend
once per route, reviews this adapter, then supplies a runtime request under
that run's `.local/`. Nothing here allocates CI, builds Office or enables itself.
`request.disabled.json` stays unauthorized; no workflow is registered.

## Four bounded cases

One synthetic 2182-byte fixture (`source.xlsx`, SHA256
`1ffcb5152b1c71bc3460f1dbe965fb7d416f6b9266dd3f9891c67b67bf0e4bcd`)
contains 17 populated cells on `PasteQA`. Source A1:C2 is rectangular (2×3), with
two formulas, numeric/text cells and six distinct styles. E5:G6 is the ordinary
target; E5:F7 is the transpose target. Existing destination formulas and outside
sentinels prevent a values-only or indiscriminate overwrite from passing.

| Mode | Required output semantics |
| --- | --- |
| Values | Source results 2/3/5/7/text/9, no destination formulas; destination styles unchanged |
| Formulas | Relative refs move, `$A$1` stays fixed: G5=`$A$1+F5`, G6=`$A$1+E6`; destination styles unchanged |
| Formats | Six corresponding source styles; destination values **and original formulas** unchanged |
| All + Transpose | 2×3→3×2 values/styles, E7/F7=`$A$1+D7` with result 13; outside G5's unchanged formula recalculates to 9 |

`oracle.py` uses standard ZIP/XML parsing, not Office/SDK reads or the product's
paste/formula helper. It checks the complete populated-cell address set, exact
strings/numbers/formula text/cache and resolved font/size/bold/italic/RGB fill/
alignment/number format against hand-enumerated expectations. Style IDs may be
renumbered. It also checks one named worksheet, ZIP CRC/unique members, worksheet
relationship resolution and XML well-formedness. It does not certify every style
property, arbitrary OOXML preservation, Excel rendering, shared-formula variants,
images, theme fidelity or other formats. Unsupported serialization must be
triaged as an oracle boundary before alleging a product bug.

Each case starts in a fresh browser context with the original immutable fixture.
The UI selects A1:C2, copies, navigates once to E5, opens Ctrl+Alt+V, selects the
mode (and Transpose when applicable), and submits. Each checkpoint downloads
actual XLSX bytes through Save as and runs the independent oracle. Undo/Redo
checkpoints are also saved. Values/formulas/formats each expect one history step.
Current source applies internal formats before input as **two transactions** for
All+Transpose: Undo 1 restores input while retaining new formats; Undo 2 restores
the complete baseline, followed by both Redos. This records the source's bounded
history contract, not a claim that two-step paste Undo satisfies every future UX
requirement. Every raw checkpoint has a unique filename and hash.

Save observation supports the production contract's two routes: one real Mod+S
can either download directly (an earlier format choice exists) or open Save as.
The download listener and dialog observer are both armed **before** that command,
with the existing 8-second timeout. Only an observed dialog permits one guarded
Save click. Observation/command/submit errors stay terminal; there is no timeout
fallback, second Mod+S or blind retry. Actual downloaded bytes still go through
the unchanged strict oracle. Each checkpoint records the observed save route.
See `save-contract-q3.md` for the retained failure boundary that motivated this
QA-only correction; it does not retroactively pass either original run.

Finally the context is closed; the saved bytes are imported through the ordinary
file chooser into a fresh context. The intended target's formula bar is checked,
followed by another actual download/XML check. This is browser fresh reimport,
not a native process restart.

## Input preflight and clipboard boundary

Before the four modes, a separate fixture copy receives `PASTE_PREFLIGHT` in N1
via a physically clicked formula input and real keyboard keys, then Save as,
context close, fresh reimport and visible formula-bar verification.

Name-box navigation uses actual pointer/Mod+A/type/Enter exactly once, then
read-only polling. The committed accessible grid selection is checked against
the requested cell/range; the name-box **draft value is never selection proof**.
Hidden mirror cells are observed only, not clicked/focused. Point qualification
requires unique, visible, enabled, writable, topmost targets and stable bounds;
trusted pointer delivery and actual input focus are required before typing.
Input failure is terminal; no fallback selectors, DOM focus or editor/model
setters are used. Diagnostic event capture and preferences are the only injected
state besides the explicit transport guard below.

Every command goes through one platform command table: Meta on darwin, Control
on Linux/Windows, including field Select All, copy, save, Undo, Redo and Alt+V.
Alt+V keeps its Alt modifier and Redo keeps Mod+Y. Source qualification:
`RekenbladExtra.tsx` accepts ctrlKey/metaKey and Alt+V; `useTabSneltoetsen.ts`
does the same for save. The pinned xlsx-react 0.5.1 command registry accepts
Mod+Z, Mod+Y and Mod+Shift+Z; its Mod matcher uses Meta on Mac. Before input,
actual navigator.platform must agree with the selected modifier; the observed
platform and actual command strings are retained. This is not a macOS UI PASS.

System clipboard access is prohibited in this allocation. The browser init guard
**aborts**, never succeeds or supplies fake clipboard contents: `execCommand`
copy/cut/paste, Clipboard API reads/writes and default clipboard events are denied.
Real Mod+C still invokes the actual app copy path, which captures source cells,
formulas and formats *before* attempting the denied OS write. A copy-denied UI
message is expected. The actual `leesKlembord` fallback then uses that app-owned
capture; the Paste Special dialog must say “From this program”. Guard integrity,
blocked calls and trusted input events are retained. The VM control proves that
underlying clipboard functions are never invoked; it is not UI acceptance.

This is explicitly **internal-copy fallback coverage under transport denial**.
It does not prove a working system clipboard, external HTML/RTF/image paste,
cross-module/app copy, arithmetic operations or all #20 acceptance criteria.
There is no native-platform claim, fake Tauri IPC or app-model mutation.

## Existing shared build contract and CLI

Uses `../../scripts/writer-proefbuild.mjs`'s `verifyBuildReceipt` before and after
the suite: full clean candidate source/tree, dependency lock, builder hash and
exact production output inventory. Ten unchanged relevant source-file hashes are
additionally qualified against `source-pins.json`; source changes require review.
No second builder or independent build-receipt validator is introduced.

Run the same suite separately for **both `/` and `/office/`** against each already
built, source-bound output. Hosted resources are served at the actual `/office/`
base, not silently redirected to `/`. An own ephemeral loopback server and fresh
headless browser contexts are used; service workers and external requests are
blocked. Before page creation/load, routeWebSocket intercepts **all** sockets
(including loopback), closes without connectToServer and records every attempt.
Missing interception API/registration failure stops before load; any WS attempt
fails the work guard, and close errors remain in the ledger. Existing Playwright/browser installations are resolved from appRoot;
no browser or dependency download is performed. Browser version/executable hash
are recorded at execution.

```sh
node qa/paste-special-20261210/browser.mjs --run \
  --appRoot /absolute/clean/candidate \
  --dist .local/shared-hosted --receipt .local/shared-hosted.build.json \
  --route /office/ --output /absolute/clean/candidate/.local/paste-hosted \
  --request /absolute/clean/candidate/.local/paste-request.json \
  --python /absolute/existing/python \
  --stopAtUTC 2026-12-10T14:35:00Z
```

The runtime request must authorize this exact scope and match source, tree,
receipt SHA256, route, output, stopAtUTC and `maxDurationMs:600000`.
Request/output must be under the appRoot's `.local/`; outputs must be new.
The absolute wall clock begins before build verification. Work has a 60-second
cleanup reserve, stops before the request's absolute time, and cannot start after
15:25 CET or extend beyond 15:35 CET. Both remain inside the user's 15:45 hard stop.
A work deadline closes the owned browser; finally independently closes browser
and server and records failures. No retry, CI registration or automatic resume.

## Performed controls / remaining gaps

```sh
node --test qa/paste-special-20261210/review.checks.mjs
python -m unittest discover -s qa/paste-special-20261210 -p test_oracle.py -v
node --check qa/paste-special-20261210/browser.mjs
```

These pure controls cover actual guard/probe/qualification/navigation functions,
clock/authorization rejection, correct draft with wrong committed selection,
hidden/disabled/occluded targets, stale/wrong pointer receipts, no input after
failure and no repeated input during read-only polls. Independent OOXML mutants
reject wrong values, formula shifts/absolute references/caches, source/sentinel
changes, wrong styles/transpose, lost destination formulas, extra cells and
duplicate ZIP members. Generated expected files are **oracle controls only**.

Remaining: integration review, frozen candidate/build receipts, explicit runtime
request, real browser preflight, all four modes/history/save/fresh-reimport on
both routes, actual event/output/resource receipts. No product PASS, FAIL, issue
update or complete #20 acceptance can be inferred from this preparation.

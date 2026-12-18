# Disabled production-browser consumer for Spreadsheet #448

Import `runSpreadsheet448({browser,url,fixture,output,budget,allocation})` from
`consumer.mjs`. Importing it performs no browser/server/build/GUI work. There is
no standalone browser-launch CLI. `request.disabled.json` is intentionally false
with no source, route, runtime path or authority filled in. It stays immutable;
the integrator supplies any later explicit allocation separately in `.local`.
No old Q4 request, date, nonce, CLI or `run()` authority is reused.

## Ownership and dependencies

This QA-only child retains product commit
`49c2b35559e1ea9d21d1bfa2cb0d54dfad34cc7d` byte-for-byte. The future integrator
candidate must contain the same pinned Ctrl+Enter adapter, localized-input helper
and WASM; its actual full source/tree must match its own build receipt. Parent #59
stays open. No new issue, source fix, vendor/Rust rebuild or release action is part
of this consumer. The #443/#444 candidate is not changed or executed here.

The parent owns one verified production build per route, its loopback static
server, the already-created browser and the absolute work/cleanup clock. It must
serve exactly that verified output at `url`; this consumer does not start another
server/build/browser or independently certify a different server implementation.
It calls the existing `verifyBuildReceipt` before and after the case, rather than
implementing another build validator.

`allocation.q4Root` must provide canonical Git bytes from Q4
`f311b7e5daefca656895304732749cd45d55a25e`, at the four paths in
`source-pins.json`. Do not copy a differently normalized or newer file silently.
Only existing helper exports are imported: platform commands, guarded pointer,
committed-selection navigation, abort-only clipboard/WS guards and the one-save
race between direct download and Save As. The original Q4 oracle is independently
imported by Python after its exact SHA check. Neither the old Q4 runner nor its
obsolete execution gate is called. No helper/controller fork or selector fallback
is introduced. The consumer's passive selection and Enter observations use the
same source-qualified mirror and intended input selectors.

## Parent interface

- `browser`: parent-owned Playwright Browser; the consumer creates/closes only its
  own fresh contexts, including a late context returned after a timeout.
- `url`: exact loopback HTTP `/` or `/office/` URL. The parent invokes once per route
  on the same frozen application point. A route is never inferred as a pass from
  the other route.
- `fixture`: absolute path to this directory's `fixtures/`; both file hashes are
  fixed in `fixture.json`. Only the Q4 source workbook's hidden locale name differs
  between the two fixtures. Values, formulas and all style bytes remain the Q4
  originals.
- `output`: fresh, nonexistent directory. Downloads and their SHA/byte ledger are
  written before content assertions. First failure stops all later cases.
- `budget`: parent's `{check(),workDeadlineMs,cleanupDeadlineMs,signal?}`. Deadlines
  are epoch milliseconds fixed before this call, work precedes cleanup, and total
  remaining time is at most ten minutes. Every helper/transport is clipped to the
  original work deadline; no case/preflight resets it. Cleanup gets only the
  parent's original reserve. Parent supervision remains required for process-wide
  interruption; this consumer does not invent a new job timer/manager.
- `allocation`: explicit authorized scope `spreadsheet448-browser-ctrlenter-locale`,
  exact url/route/output/source/tree/platform, `stopAtUTC` equal to the cleanup
  deadline, `qaManifestSha256`, `appRoot`, `dist`, `receipt`,
  `buildReceiptSha256`, `q4Root` and absolute `python` executable. Placeholder fields
  in the disabled JSON are not execution permission. Runtime-code/fixture hashes
  in `files.json`, Q4 bytes, and source/build receipt must qualify before UI.

The parent must keep its own route server/browser alive until the consumer's
cleanup receipt is written. The consumer never closes the shared Browser. HTTP
is restricted to the parent's origin, all WebSockets are denied before page load,
service workers are blocked and clipboard access is abort-only. No system
clipboard input/output or SDK/model/DOM focus setter is used for acceptance.

## Bounded actual UI plan â€” NOT RUN

1. Existing Q4 preflight: pointer Open/file chooser, select N1 through the name box
   and committed mirror, pointer formula field, real keys and sentinel, one save,
   fresh context, visible field readback and independent saved XML.
2. Each original en-US and nl-NL fixture opens in a fresh context. Select A1:A2
   through Q4's name-box route and assert committed selection. Pointer the actual
   formula field, use platform Select All, type raw `1.234`, require exact field
   value/focus, then exactly one Control+Enter or Meta+Enter. A passive earliest
   window listener records trusted Enter, modifier, intended field, focus and raw
   value before the app handler runs. No retry after unknown input.
3. Require the committed A1:A2 selection, save actual XLSX, Undo/save baseline,
   Redo/save correct final values. Reopen that last file in a new context, select
   C1 and read its unchanged formula, then save/recheck actual XML again.
4. Independent oracle requires A1=A2=1.234 (en-US) or 1234 (nl-NL). Dependent C1 is
   4.234/1237; C2 and L1 are 2.468/2468. It checks every populated cell and formula,
   exact formula attributes, no extra/duplicate cells, unchanged style bytes and
   cell style indices, hidden region name and preserved source cells. The source
   baseline and preflight sentinel are separately enumerated. Unknown saved bytes
   are retained before any FAIL; no extra save, fallback or expectation adaptation.

These are browser checks only. A successful browser context close is not native
normal-exit/wait0/newPID evidence. Both browser routes and Windows/Linux/macOS
native shortcut/focus/input/save/reopen remain NOT RUN in this authoring task.

## Pure/source checks and CLI

With canonical Q4 bytes already available, set `OOS448_Q4_ROOT` to that checkout:

```sh
node --test qa/spreadsheet448-20261215/review.checks.mjs
python qa/spreadsheet448-20261215/review_oracle.py
node --check qa/spreadsheet448-20261215/consumer.mjs
```

The read-only independent saved-file CLI is:

```text
python qa/spreadsheet448-20261215/oracle.py Q4_ORACLE.py SAVED.xlsx ORIGINAL_FIXTURE.xlsx en-US final
```

Stages are `baseline`, `final` or `preflight`; locale is en-US or nl-NL. The CLI
prints actual+expected snapshots and FAIL rather than turning a parser error into
PASS. It performs no UI or formula calculation.

Initial authoring results: 22 Node controls passed; Python's two test methods cover
six fixed positives and nine concrete value/cache/formula/style/extra/duplicate/
locale mutants. Six actual public-engine fixture save/Undo/Redo outputs match the
strict independent oracle. These are compatibility/source checks, not browser
acceptance or a physical shortcut run. Syntax checks pass. Original outputs and
control logs are in `review-proof/`. The parent #448 repair's 26 tests/TSC evidence
remains separate and is not relabelled as browser proof. No browser, app, server,
clipboard, screen capture, build, host, CI or download was started here.

## Narrow review closure (no execution permission)

Peer `c987bedcfb83520058f774d835b58be5fd69bda2` found exactly two blockers on
63c48e01. Its original CHANGES_REQUIRED receipt remains preserved there; source
#448 was not rejected by this QA review. This delta changes no application code,
fixture, oracle, UI step, source pin, scope, clock or disabled allocation.

- R448-1: the shared actual Git-object hashing function now has an explicit 16 MiB
  output cap and retains the original clipped 5-second/parent timeout. Actual
  7,797,977-byte WASM hashing succeeds with the pinned SHA. A source mutant of this
  same helper restoring 1 MiB fails with ENOBUFS; no hashing criterion is skipped.
- R448-2: the static local sibling verifier import is removed. After all four Q4
  size/SHA checks, the actually used build verifier is dynamically imported from
  that qualified Q4 path, alongside its qualified driver. Both used modules are
  loaded only after qualification. The existing built-in-only transitive closure
  remains. Replacing an unqualified sibling triggers zero imports/calls. The real
  canonical verifier rejects a nonexistent dist; corrupting the selected verifier
  rejects before module code executes. No successful verifier mock is used.

All 25 focused Node controls pass, including the three actual closure controls.
Unchanged Python/oracle/core output evidence is reused, not rerun or relabelled.
`review-closure.json` records the finding/closure mapping; the old logs remain
alongside `review-proof/closure-node-controls.tap`. Same-peer review is pending.
Default authority stays false/null and no browser/build/host/GUI/CI is started.

## 18 December continuation — disabled, runtime NOT RUN

QA branch starts at main `75cf4eaf6612afc769c03cad7110a9a363c304ca`.
That main does **not** contain the unmerged #448 handler repair. This is not a
regression claim: PR450 remained draft. The separate qualified application is
`747f0bc7244a5d56bdaceaa6374f2b4d4df74eea`; the three original product hashes stay
unchanged. Eight additional dialog/locale/translation source hashes bind the new
UI route; those eight files are identical on APP747f and QA_BASE75. A future
combination must satisfy every pinned file and its own complete build receipt.
No product changes are made by this branch.

The API and runtime folder remain `runSpreadsheet448({browser,url,fixture,output,
budget,allocation})` and `qa/spreadsheet448-20261215/`. The parent must invoke this
consumer independently of #447: a #447 failure is not a reason to skip #448.
The consumer still stops on its own first failure. No old date/nonce/request is
reactivated: the parent supplies a fresh explicit allocation, exact source/tree,
verified receipt and original absolute clock. There is no embedded obsolete date
gate to relax. Today's parent stop is 15:30 CET (14:30 UTC), with wind-down at
15:10 and evidence/cleanup at 15:20. Do not start a run whose complete work and
cleanup budget cannot fit. This authoring task grants no execution authority.

The existing preflight and both original-locale cases are retained. The added
case runs last and is separately recorded:

1. Open the original en-US fixture, select committed A1:A2, and use real platform
   Ctrl/Command+1. The source-qualified Format Cells dialog's ordinary Workbook
   locale SELECT must initially be en-US with the exact ten source options.
2. Reuse Q4's existing guarded physical pointer. Require actual SELECT focus;
   two real ArrowUp keys and Enter choose nl-NL. Require the exact value and
   trusted, focused, intended change events. No selectOption/DOM value setter,
   fallback selector, clipboard or SDK setter is used. Preview readiness waits
   read-only within the same parent deadline, then one guarded OK click applies.
3. Save an actual `locale-only.xlsx`. The unchanged independent XML oracle must
   prove baseline values/formulas/all style bytes/indices, with nl-NL metadata.
4. Close that context. Hash the retained file before reopening exactly its bytes
   in a fresh context. Require different context identity, increasing context
   ordinal, previous close receipt and matching saved/input SHA. Only then type
   `1.234` and real modified Enter, then perform the same strict final-value,
   Undo/baseline, Redo/final and fresh-context final-reopen checks as the old cases.

Saved-output hashes and input hashes expose the lineage; this fills the *planned*
locale-only-fresh-reopen gap left explicit in persist proof `c08699d6`. That old
engine proof remains valid within its original boundary; this authoring does not
promote it to a UI pass. The new native SELECT route has not been exercised on
any browser/platform. Both `/` and `/office/` and Windows/Linux/macOS native
acceptance remain NOT RUN here. `review-20261218/receipt.json` records actual
pure/source checks separately from historical 15 December evidence.

## Mac diagnostic child — no workaround or execution authority

The original allocation-1 Mac FAIL and 10 correct XLSX files remain qualified in
`docs/tests/448-allocation1-20261218/`. This child observes the boundary without
changing Mod+1, the guarded pointer, the **exact ArrowUp → ArrowUp → Enter loop**,
the expected locale, the 8-second locator timeout, XML criteria or parent clock.
It does not fix a product or assert that Enter submitted the form.

Only a darwin `QA448-locale-only.xlsx` context receives the passive init observer,
before app scripts and before the original input. Window-capture listeners read
keydown/up, change, input, submit and focus/blur events. Mutation observation
records exact dialog appearance/removal. Each record includes real `isTrusted`
(null for mutations), connected/current SELECT/value/focus, dialog count, active
element and source-qualified tab/pane context. A microtask records another actual
state with `eventPhase`/`dispatchEnded`; it is not assumed to be post-dispatch if
the event still has a nonzero phase. A direct buffer/current-state read happens
after all three existing key transports. **No new await, RPC or wait is inserted
between those three calls.**

The ledger holds at most 96 rows/pending microtasks, eight clipped error strings;
overflow is explicit. Failure DOM is limited to two 16 KiB dialog excerpts,
4 KiB remembered SELECT, 2 KiB active element and 8 KiB body tail. Q4's existing
last 96 event records are included on failure. No product getter/model setter,
focus, dispatch, clipboard or extra pointer/key action is used.

The optional post-key and failure reads each have a 750 ms maximum **inside** the
original work deadline, including their journal operation; neither gets cleanup
time or resets the work clock. Failure observation happens before context
cleanup. Missing observer, DOM/transport/read/journal errors or an expired parent
clock produce explicit UNAVAILABLE diagnostics and preserve the original main
failure. Recorded diagnostics are not a functional PASS or native acceptance.
Owned context close disposes its listeners/observer; no timer, browser, server or
host is created by the consumer.

Default request remains false/null. Root owns any fresh reviewed Mac-only
allocation/parent assembly on the same APP747f; this branch starts no job. The
API, runtime folder and original Q4 dependency closure are unchanged.
Pure actual-function/AST checks can run with existing project dependencies:

```sh
OOS448_TYPESCRIPT=/absolute/existing/node_modules/typescript/lib/typescript.js node --test qa/spreadsheet448-20261215/diagnostic.checks.mjs
```

The AST control restores *only* declared diagnostic additions and requires the
entire remaining consumer AST to equal 7c71, rejecting changed key sequence and
timeout mutants. Fake-DOM tests exercise the actual observer/retention functions;
they do not prove any Mac/browser event outcome. Runtime remains NOT RUN here.

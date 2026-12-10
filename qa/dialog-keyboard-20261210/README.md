# Dialog keyboard subset — 10 December 2026

Preparation on `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree
`a7c901fc4462c70667e40012f157b606eccea3c0`, version 2026.50.1.
Only this QA directory changes. No product fix, issue status change, build,
browser launch, download, native host or main write is part of preparation.

## Scoped production cases

| Module/fixture | Actual opener | Dialog and initial field | Expected cancellation |
|---|---|---|---|
| Writer / `public/templates/nieuw.docx` | F12 | Save as / filename | Original filename on reopen |
| Spreadsheet / `public/templates/nieuw.xlsx` | F12 | Save as / filename | Original filename on reopen |
| Presentation / `public/templates/nieuw.pptx` | F12 | Save as / filename | Original filename on reopen |
| Each of those three modules | F1 | Keyboard shortcuts / Search keyboard shortcuts | Empty search on reopen |

Each case uses a fresh module context, the real production file input, active
document tab and ribbon readiness, then a real active-tab click to restore the
document opener through the product. No pre-dialog Tab is sent. The production
dialog must assign initial field focus itself. Type a
synthetic unfinished draft using real keyboard events, traverse the entire
qualified sequential Tab ring in both directions, and require the same draft,
stable controls, focus inside, and `:focus-visible`. Escape must close and restore
the exact connected opener. Reopen, verify the draft was canceled, and Escape
again. No Save/Enter/format-change command is issued. File chooser, download,
popup, tab/name/dirty UI changes or page errors fail the case.

This is the supported **browser** input route. It does not prove a native file
picker, native shortcuts, saved document bytes, persistence, screen reader
behavior, focus-indicator contrast or every dialog in #24. CSS `:focus-visible`
is recorded as keyboard-modality evidence, not a visual contrast measurement.
Save-as uses its own implementation; Help exercises `Dialoog`. `Modal`, nested
modals, modeless Spreadsheet panels and all app-special dialogs remain NOTRUN.
#395 is co-editing and has no acceptance coverage here.

## Source qualification

`source-contract.json` binds canonical Git bytes for the real opener, save-as
cancel/return-focus logic, `Dialoog`, `Modal`, dialog stack, focus utilities,
Help/search, English labels, existing focus tests and all three template bytes.
Relevant paths are `OfficeStudio.tsx:595` (capture previous focus),
`OpslaanAlsDialoog.tsx:112` (initial/return focus), `:266` (Tab/Escape),
`useTabSneltoetsen.ts:50` (F12), `Werkruimtehulp.tsx:22` (F1),
`SneltoetsenOverzicht.tsx:104` (real search), `Dialoog.tsx:40` (inert/return focus),
`:93` (Tab/Escape), and `focus.ts:26` (visible enabled controls).
Line numbers are navigation aids; pinned bytes are authoritative.

The runner reuses `scripts/writer-proefbuild.mjs:verifyBuildReceipt` before and
after the test: clean actual app source/tree, dependency lock, builder identity
and **all** frontend output bytes. A combined candidate may have another exact
commit/tree only through root's explicit request and matching build receipt;
every relevant pinned dialog/fixture source byte must still match. If a dialog
source changes, stop and review a new source contract. Do not silently rebind.

## Commands

Safe now (no browser dependency or server):

```text
node --test qa/dialog-keyboard-20261210/contract.checks.mjs
node --test qa/dialog-keyboard-20261210/module.checks.mjs
node --test qa/dialog-keyboard-20261210/radio.checks.mjs
node --test qa/dialog-keyboard-20261210/prelude.checks.mjs
node qa/dialog-keyboard-20261210/entry.mjs
```

The default entry validates the baseline provenance and all 18 relevant blobs
at the actual current HEAD, and rejects staged/unstaged changes to those files.
It reports `compatibleHead`/`compatibleTree` separately from baseline
`appCommit`/`appTree`. Unrelated combined-candidate product changes do not
invalidate this limited source compatibility result or enable execution.
The committed request remains **disabled**. There
is no automatic execution, CI workflow or generated live authority.

After integration review, root supplies an absolute `.local` request path, one
already built production frontend/receipt, a fresh proof output directory with
an existing parent, and a real absolute stop time. No rebuild inside this runner:

```text
node qa/dialog-keyboard-20261210/entry.mjs --run --appRoot <absolute-checkout> --dist <absolute-dist> --receipt <absolute-build-receipt.json> --route /office/ --output <absolute-new-proof-directory> --stopAtUTC <2026-12-10T...Z> --request <absolute-root-local-request.json>
```

Repeat on `/` only against that route's own matching receipt. The request names
the same CLI fields plus `enabled:true`, `allowBrowser:true`,
`allowBuild/allowNative/allowMain/allowPublish:false`, exact `appCommit`, `appTree`,
`receiptSha256`, exact reviewed `qaCommit` and integer `maxDurationMs` (30 seconds to 8 minutes inclusive).
All authority stays in root's local file. No nonce/admin protocol is added.
The hard user stop is **15:45 CET** (`14:45:00Z`), enforced independently in
`validateRunRequest`; root must choose an earlier `stopAtUTC` with
time for proof and cleanup. The runner reserves 15 seconds from its original
absolute budget and does not reset it per case. Root CI retains its own outer
timeout. Both Playwright and Vite are resolved from the actual app checkout;
`OOS_PLAYWRIGHT_MODULE` may supply an installed test-tool module path.

Before either preview-server or browser start, tooling imports are qualified as
real functions: named `chromium`/`preview` or their CJS `default`-namespace forms.
Missing or conflicting aliases and a nonfunction `chromium.launch` fail before
any start attempt. The chosen export paths remain in the runner report.
Per-resource `attempted`, `created`, `closeAttempted` and `closed` states distinguish
an unstarted browser (`false/false/false/null`) from successful cleanup. The
browser-only report always says native `NOTRUN`; cases start as `NOT_STARTED`.
Synthetic CJS/ESM fixtures qualify Node module loading only, never Chromium or
native app functionality. The original Mac run `48520513608` is not retried or
relabelled by this QA correction; its retained report is hash-referenced separately.

Only loopback production HTTP requests are permitted; external HTTP requests
are blocked. All WebSocket routes are closed without connecting upstream,
including loopback WS. HTTP and WS attempts/actions/times remain in the report;
blocking does not establish a general zero-egress claim. An installed Playwright
without `context.routeWebSocket` fails before page creation/loading.
Original error strings, names, messages and stacks are retained in runner/case
and page-error evidence, including cleanup failures where applicable.
Settings init-script selects English and disables spelling only. No injected
controls, DOM `.focus()`, model setter, IndexedDB patch or clipboard operation.
Each own browser context closes in `finally`; own browser and server close in
the outer `finally`. There is no local CUA/recording session to dispose.

## Verified now / still pending

Thirty Node tests passed on Windows: canonical bindings, disabled entry, source
tampering/duplicates, explicit CLI, supported routes, absolute deadline clipping,
rights/path/hash/expired-budget negatives, direct hard-stop enforcement, bounded
ring arithmetic, fake HTTP/WS policy/availability and exact error-stack retention.
A temporary real Git history verifies an unrelated combined change is compatible
while each of the 18 relevant files is refused when modified, staged or committed;
its owned temporary directory is checked before cleanup. Five additional checks
exercise actual synthetic CJS/ESM imports, missing/malformed/ambiguous exports
and resource states before any start. These
are static/pure checks, **not UI acceptance**. Existing Vitest focus/stack suites
have been read but not rerun in this dependency-free worktree. Linux local test
environment and actual Chromium browser cases are not run here.

Pending: coordinator binding of this separate QA revision to the already frozen
app/frontend receipts for `/` and `/office/`, review of the narrow module delta,
any fresh explicitly allocated browser run and the six
production cases. All native Windows/Linux/macOS editing/saving controls remain
outside this browser-only task. No product defect is inferred from preparation.

## Q3 sequential-radio correction

Both retained Linux routes on app `d4ae9aeb` / QA `415225292520b34cb2f8d89dd442d8bbfca11f1f`
stopped at the second forward Tab: raw candidate index 1 (checked Word-format
radio) moved to index 9 (password checkbox), while the old test expected index 2
(unchecked IFCX radio). Both original PNGs/reports remain retained unchanged.
The Save-as source binds these native inputs to the same `name` and one `checked`
format; the raw list included eight format radios as if each were a sequential
Tab stop. The screenshot confirms selected Word and focused password checkbox.
This establishes a QA expectation defect at that boundary, not a full product
dialog pass. Escape, reverse/wrap and later cases were not reached in Q3.

Only the explicit Save-as policy qualifies named native radio groups: fresh DOM
reads record name/form/tree, all peer membership, exactly one checked member,
eligibility and whether the whole group stays inside the owned dialog. Missing,
unselected, multiply selected, hidden/disabled selected, external or ambiguous
groups stop rather than guessing a first radio. Positive tabindex also stops.
The expected sequential indices use only that selected radio; all raw controls
and checked/group metadata remain in each unchanged fingerprint/ledger.
The explicit-controls Help policy is unchanged. Arrow-key format selection is
not covered. The loop performs exactly one forward and reverse qualified ring,
never additional Tabs until success. Focus containment/visibility, draft,
source/build/hash/time/cleanup and opener restoration criteria stay unchanged.

Four pure radio-policy checks cover the source-modeled Q3 shape (not a replay
with newly invented DOM facts), raw immutability and refusal cases. Historical
Q3 remains FAIL and cannot become fresh action proof; no rerun is performed.

## Q4 prelude correction (separate QA ref, same frozen C1 app)

Exact predecessor QA `f311b7e5daefca656895304732749cd45d55a25e` remains historical.
The original Q4 Linux dirty result and separate Mac pre-dialog timeout remain
FAIL. Source proves the previous prelude contained a potentially editing Tab:
the actual tab click restores editor focus and ordinary Writer Tab inserts a
tab character. Original key-target/time/content evidence is insufficient to
declare that exact consumption or a Cancel product cause proven.

The replacement waits for the actual visible header Save-as button to be enabled,
matching the product's `bezig/gereed` opening gate. The original clean baseline
stays at its existing point after tab/ribbon observation. It is never moved to
accept dirtiness. The original 15-second module-readiness clock is shared with
this predicate and is not reset; global eight-minute/absolute-stop/cleanup clocks
remain unchanged. Real tab click is retained, no pre-dialog key is sent, and a
fresh read-only ownership check qualifies the connected current-document opener.
Body/HTML/wrong-document/outside-panel/unknown/modal/unready focus stops. A unique
actual Writer yrs-input portal is supported explicitly; there is no generic
role/label/unknown-portal fallback. F12/F1 and all six cases remain mandatory.

The original 18-file source contract remains byte-identical. Additional
`prelude-source.json` pins five needed tab-focus/Tab-routing/public-label sources
to **C1 d4ae9aeb / tree90c6b16b**. Runtime verifies that exact app commit/tree and
every extra source hash before starting tools. This QA lane is not an implicit
rebind to newer main; a changed app requires review.

An additive bounded observer records workspace, public readiness, actual focus,
key targets/modifiers/trust and monotonic/UTC times. It samples state changes,
milestones, and before/after modal keys. It never focuses, changes app state,
prevents events or calls an editor. Every sample since the original baseline
must match it, including a transient dirty state followed by a clean state.
Unknown/missing/overflowed evidence fails. The entire trace and rejected snapshots
are preserved before context cleanup. DOM reads and observer callbacks add
measurement overhead; no zero-overhead or historical causal-fix claim is made.

Seven new checks execute the actual prelude/mark/source-validation functions with
synthetic page observations: zero keys, public-ready gating, dirty/unknown focus,
expired/non-reset clocks, transient dirtiness and per-source/ref tampering.
They prove QA contracts only. No browser, native host, appbuild or retry is
started by this preparation; default authority remains closed.

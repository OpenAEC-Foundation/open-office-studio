# Disabled optimized Suite consumer for #27 / C2

An additional explicitly disabled **Windows-headless-local** lane is documented
in [LOCAL.md](LOCAL.md). It reuses the root-qualified existing Suiteoutput and
unchanged canonical #401 owned-child supervisor, with a fresh truthful local
parent clock. No GitHub environment is invented. The Linux-CI validation path
remains separate; only the browser case/egress/oracle/cleanup body is shared.

Current follow-up: root's joint run46416788828 remains **FAIL** at Presentation
Undo. The edited and purported-undo PPTX files are byte-identical and both retain
the real referenced notes-body marker; the strict oracle correctly rejected it.
The changed QA code now requires closed SaveAs modal, editable focused notes and
enabled notes-specific history before exactly one Ctrl+Z/Y. It records passive
before/after/failure DOM observations and requires the exact live text transition
before the existing unchanged saved-XML oracle. No alternate button, retry,
blind delay or accepted marker is substituted. Raw proof did not capture focus,
so this identifies a missing test precondition; product/driver causality remains
open until a separately allocated actual test.

All execution/review flags remain false; live C2/source/tree/package/output/
allocation/clock fields remain null. No new browser/host/download/build was
started by this follow-up. `notes-history-followup.json` records the current
bounded tests and old failure qualification. `reuse-existing-output.proposed.json`
is a **disabled proposal only** for root's one-time qualification/reuse of the
already-built same-C2 Suite artifact despite later consumer failure. It introduces
no builder/downloader or permission and cannot certify C3 code. The original #27
feature `36c2b678` and historical proof `4409e496` are unchanged.

The original `preparation.json`/`preparation-contracts.log` describe the earlier 23-test proposal on `0fe24db0`; `correction.json` and its log describe the subsequent81-test prepared pin. Those receipts remain historical. The protocol baseline below is unchanged; actual joint-run state and this narrow follow-up are recorded above and in the new receipt.

## Existing producer, one Suite build

D410 owns the producer. This consumer calls only the unchanged AppRoot export:

```javascript
verifyBuildReceipt({
  outDir: appRoot + '/.local/chord380-optimized-office',
  route: '/office/', receiptPath: outDir + '.build.json', cwd: appRoot
})
```

It never calls the build export/CLI or builds seven apps. SchemaVersion1 binds source/tree, route, output path, lock SHA256, builder SHA256 and the entire regular-file path→SHA256 map; no extra/missing/changed files or symlinks. The producer does not record native modes/sizes. Own before/after inventory adds entry type and file size/hash without inventing producer metadata.

The `chord380-optimized-office-build-v2` envelope's final fields/hashes still require D410 freeze/root review. Activation must pin the entire expected envelope plus its digest, producer source/tree/wrapper/review, AppRoot source/tree/verifier, QA source/tree/helper manifest and retained inputs. AppRoot, producer and this QA root remain separate, and AppRoot must match `CHORD380_APP_ROOT`.

## Shared absolute clock; external supervision is mandatory

The known D410 interface was initially read from its then-uncommitted `qa/sxc-chord-render/optimized/{budget.mjs,supervisor.py}`. The correction receipt records the subsequently observed producer commit. This is interface alignment, not an independent producer PASS/freeze. All corresponding live hashes and `supervision.contractReviewed` remain closed until the actual producer code and the root-owned callback are reviewed.

- `CHORD380_BUDGET` points to the once-created `.chord380-supervisor/absolute-clock.json`, schema `chord380-absolute-budget-v2`, profile `joint20`. Its exact digest, C2/producer source/tree and run/attempt are bound; a replacement consumer clock is rejected.
- Global work/cleanup/upload cutoffs are exactly original job-start +17/+19/+20 minutes. The inherited `CHORD380_STAGE_STOP_AT_MS` may shorten work further; it cannot extend the shared phase or job clock. The request expiry equals the original +20-minute upload cutoff, never a fresh relative 20 minutes.
- Browser work stops one second before the earlier global/phase boundary so the existing `markCleanup()` protocol can announce cleanup before the supervisor's work cutoff. Cleanup operations use the original +19-minute boundary with the supervisor's five-second report/transition reserve. Every pending-launch, context/server-close, post-verification and report wait is clipped to that same clock. No per-stage renewal is introduced.
- The verified producer's existing `loadClock`/`markCleanup` exports are reused. `CHORD380_SCOPE`, `CHORD380_STAGE_STATE` and the exact `counter27-consumer.state.json` path are required. There is no second supervisor. The root must add this consumer through the external supervisor's existing `run_stage(..., name='counter27-consumer', phase='consumers')` callback on the same Suite output.
- Node promise timeouts cannot interrupt blocked synchronous work or guarantee browser descendants exited. D410's separately reviewed external scoped process-tree supervisor is therefore a mandatory execution gate. Its actual stage/exit/owned-tree evidence is required; a consumer JSON alone is not sufficient acceptance. Upload is owned by that outer job and must remain below +20.

The committed request contains no runnable allocation. No workflow is added or enabled by this consumer.

## Application-root dependencies, no QA fallback

There are no early QA-root imports of Playwright, fflate or xmldom. Only after AppRoot source/lock/build-receipt qualification does `createRequire(appRoot/package.json)` resolve them. Resolved entries must lie under the real AppRoot node_modules tree, and package name/exact version must match AppRoot/package.json. Actual entry and metadata hashes are recorded. Missing/wrong dependencies fail; no QA-root fallback or second pnpm install is attempted. Parser functions are passed to an oracle factory and then to the UI cases.

## Exact target oracles and narrow combination cases

Real UI file choice, pointer/keyboard edit, Undo/Redo, download, fresh browser context and later pristine New are retained for all three modules, plus closed-context preference persistence and source/snapshot immutability.

- Writer: exact main body paragraphs/text/control tokens. Metadata/header/orphan markers cannot satisfy a body edit.
- Spreadsheet: actual first-sheet Z99 value/type/formula state, resolving its referenced shared string or inline string and joining rich-string runs. All unedited source cells/sheets remain controls; an orphan shared string or matching formula cache cannot pass as the typed literal.
- Presentation: first slide's **referenced** notes-body placeholder, joining all text runs; original slide text remains unchanged. An orphan notes part or other metadata cannot satisfy the edit.
- Replace Writer's default with the verified production Memo and compare its body; clear then edit/save the verified blank; corrupt only the owned Writer IndexedDB snapshot as a labelled QA-negative setup and require the visible blank-fallback warning. No source template or production asset is overwritten.

Only the manifest's `/office/` files are served, GET/HEAD only, with per-response byte hashes. Service workers are blocked, Tauri is not injected, and outside-origin/non-GET requests (including feedback) are aborted and fail the result. Initial/module/cleanup checkpoints remain `passed=false`; final PASS additionally requires all cleanup, post-inventory, network and global timing checks. No retry is automatic.

## Preparation checks and pending runtime gates

Current local tests: 81 PASS, no skips — 27 contract guards, 10 deadline controls, 8 shared-clock/scope bindings, 4 dependency-root negatives, and 32 target-oracle controls (18 existing real saved outputs plus 14 metadata/orphan/extra-run/source-control/cache cases). These are read-only/synthetic preparation checks, not an optimized C2 browser result. The explicit legacy feature AppRoot used for parser-library qualification is recorded in the correction receipt; it is not presented as C2.

```powershell
$env:DEFAULT27_TEST_APP_ROOT='<explicit application checkout with qualified installed dependencies>'
node --test qa/default-template27/optimized/contract.test.mjs qa/default-template27/optimized/budget.test.mjs qa/default-template27/optimized/supervision.test.mjs qa/default-template27/optimized/dependencies.test.mjs qa/default-template27/optimized/oracles.test.mjs
# Only after exact root review, final D410 freeze/callback and allocation:
node qa/default-template27/optimized/run.mjs .local/<frozen-consumer-request>.json
```

Pending: exact final supervisor/producer/envelope compatibility; actual C2 and runtime request; independent correction review; first real allocated optimized `/office/` browser/focus/download/lifecycle qualification. Native Windows/Linux/macOS is separate integration evidence. No current preparation result implies those checks passed.

Only own temporary contract directories were created and removed after containment checks. No app/recording/Computer Use session was started or another chat's process touched. Main, tags, releases, runtime, C1, historical evidence and D410's files are untouched.

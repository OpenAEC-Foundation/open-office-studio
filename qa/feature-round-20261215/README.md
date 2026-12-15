# Disabled browser integration for #447 and #448

Fixed APP `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea` / tree `c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb`; original main `f7681531b1921820d84f06d5c2f50e32cb772f3f`. APP is a separate immutable checkout at `.local/app`; this QA branch is `.local/control`. No #443 consumer, fixture, oracle or authority is included. The seven exact APP differences from main are bound in `app-inputs.json`; the separate full APP and QA trees are checked before/after commands and both routes. QA may change only the existing workflow and four new QA folders. Package, lock and public builder must match. Canonical full Git blobs and actual files, including binary fixtures and all consumer/Q4 dependencies, are inventoried; Git reads are clipped to the original work deadline and bounded to 5s/16MiB per command. A batched Git-blob read avoids one process per module while retaining every size/hash check.

Consumers are copied verbatim:

- Navigator447 `3831849177162f8042b3aa3409a764c6135790fc`, independent source closure `5a7728500be1dac9645cc00a19f771f7fc6fb1f6`, receipt `059ea0a202fa088fbc03044f4dbed5ef11cd0cbbf3602fc229d74e39473b6119`.
- Spreadsheet448 `85d9990509d864e06c482e972c29c7833b77e4ac`, source closure PASS reported by root; its actual independent receipt hash must be bound in root's new request.

All functional browser/native results remain NOT_RUN here. These source reviews and pure checks do not constitute consumer runtime acceptance.

Exactly four canonical Q4 files from `f311b7e5daefca656895304732749cd45d55a25e` are in `qa/q4-448-runtime-20261215`. Their expected bytes/SHA come from the unchanged Spreadsheet consumer. Only qualified helper exports are imported, never old Q4 execution authority/CLI. The private job supplies `GIT_CONFIG_COUNT=1`, `GIT_CONFIG_KEY_0=core.autocrlf`, `GIT_CONFIG_VALUE_0=false` for its two checkouts. This is scoped environment configuration, not a global Git setting or APP patch. It prevents Windows CRLF materialization of the APP builder from disagreeing with the exact canonical Q4 verifier's own-builder hash. Source qualification requires the actual APP builder to equal that exact Q4 builder before install, build or UI. A mismatch stops without normalization or fallback. A real temporary-Git test checks this representation path while preserving commit/tree.

## Authority, clocks and execution

The already registered `.github/workflows/office-tab-focus.yml` has one additional explicit manual purpose `feature447448`, default `feature_private_qa=false`. Its original PR filters and normal job steps remain verbatim; only the manual-purpose job condition is added. Normal PR runs/default manual behavior are retained. The private matrix is Linux/Windows/macOS headless Chromium on the same APP. It provides browser functional evidence only, not native app/HID/OS clipboard evidence.

`authority.mjs` is embedded verbatim before checkout. Root alone supplies canonical-base64 request bytes and SHA, exact workflow/ref/actor/triggering actor/attempt1/day/source/tree, module and review hashes, a fresh nonce and original deadlines. `request.disabled.json` is false/null and grants no permission. Queue allowance is <=5min. Required budgets remain one original 35-minute work +5-minute cleanup +3-minute upload within the 45-minute job. Input <=2026-12-15 13:40UTC, proof/upload <=13:50UTC, hard stop14:00UTC (15:00CET). Late starts with insufficient full reserve fail before checkout; no retry/renewal is implemented.

Both routes `/` and `/office/` receive exactly one unchanged public `scripts/writer-proefbuild.mjs` production build and before/after `verifyBuildReceipt({cwd,outDir,receiptPath,route})`. Actual served files are receipt-listed and hashed per HTTP response. Vite/Chromium named/default exports are checked before any server/browser; chosen exports and entry hashes are recorded. HTTP is own-origin only, all WebSockets denied before pages, service workers blocked, no bridge/diagnostic app build or success mocks. Each route child owns its server/browser and tracks its own contexts, including unresolved/late creation. Consumer cleanup is checked independently. The unchanged own-command supervisor gives the route child an absolute process-group deadline; forced/unknown exit cannot be PASS. Parent `finally` retains original errors/stacks, attempts own cleanup and rechecks APP/build/QA even after failure. Consumer Promise.races are not claimed to cancel underlying transport; parent/browser/process supervision remains necessary.

Each original route budget is 9m30: Navigator work3m+own cleanup20s, Spreadsheet work5m+own cleanup20s, parent reserve30s plus20s setup slack. The two routes require19m. Before setup >=25m must remain; fixed dependency/Chromium commands require21m, builds19m30. Actual case start requires the complete remaining consumer sum plus parent cleanup to fit; no shortened slot, timer reset, retry or second-route promotion. Navigator receives `{workUntil,cleanupUntil}`; Spreadsheet receives the same original epoch values as `{workDeadlineMs,cleanupDeadlineMs,check}`. Every root request remains bounded by the first clock, even when later cases start early. Failure or incomplete cleanup stops the second case/route.

Explicit entry after root review and allocation:

```
node qa/feature-round-20261215/run.mjs --run ABSOLUTE_APP_ROOT
```

The workflow calls the fixed qualifier/commands and this entry. `FEATURE_REQUEST_BASE64`, `FEATURE_REQUEST_SHA256`, `FEATURE_PURPOSE` and the exclusive first-step allocation file are required. No arbitrary module, command argv, source, route, fixture or Q4 root can be selected. No process/server/browser is started by importing the parent.

## Local preparation verification

```
node --test qa/feature-round-20261215/contract.checks.mjs qa/feature-round-20261215/build-options.checks.mjs
```

These are pure authority/source/clock/sequence/network/export checks plus disposable local Git fixtures and the real public verifier. Original consumer tests/source proofs remain copied and are not relabelled as fresh UI results. Source/hash/inventory/CLI/syntax success alone does not establish a working selector, clipboard, rendering, Ctrl+Enter or Navigator case on any host.

## Whole-round owned entry closure

The workflow now calls `round-entry.mjs --run APPROOT`. That fixed entry owns the complete existing `run.mjs`, including canonical pre/post route verifier awaits, under exactly the original `plan.workEndMs`; it adds no clock and changes no setup/case floor or35+5+3 reserve. Its fixed receipt is `.local/feature-round-parent/round-supervisor.json` with original first/work/cleanup/upload times and streams. A timed-out, signalled, unobserved, late or cleanup-unconfirmed main exit is never PASS. Direct main CLI requires its actual entry parent PID; route-child ownership checks remain unchanged. The inherited supervisor still scopes POSIX kills to the group it created; entry root-exit evidence is not a new universal claim about independently detached descendant groups. Existing route supervisors/consumer cleanup retain their own receipts. The exact independent448 receipt is now bound to `c73dbdb519fdd808e95c5791e3074e88d599bd0943bb3e37434767ccc9547352`; any other nonzero64hex is rejected.

Every route-start now requires the complete remaining9m30 routes plus10s before original workEnd. Each route keeps its full9m30; cases and35+5+3 remain unchanged. The last inner route therefore reaches its own kill/receipt deadline before the outer workEnd−5s stop. Starting too late fails rather than shortening a slot. This does not upgrade the inherited process-group controller into a generic descendant manager; unconfirmed cleanup staysFAIL and job teardown remains a fallback.

## Mandatory actual-runner preflight

After APP/QA dependency installation and before Chromium installation or either build, the private job unconditionally executes the complete23 parent tests (contract/build-options/entry) via fixed `command.mjs parent-checks`. It uses the unchanged supervisor and original `plan.workEndMs`, with21min minimum remaining. The fixed Node argv selects the TAP reporter; full stdout/stderr and the supervisor receipt are retained under the existing `.local/feature-round-parent/` upload. Failure aborts all later build/browser steps; there is no continue-on-error, skip, fallback, retry or test weakening. Local Windows evidence reported21/23 because taskkill raised Quota violation/ETIMEDOUT; the resulting unconfirmed cleanup was correctly rejected and is not a source/browser PASS. Fresh allocated runners must qualify their own complete test set before any UI. The test/own-command bytes and all APP/consumer/Q4/authority/budget inputs are unchanged by this wiring closure.

## R2 isolated-clone preflight closure

Allocation1 `49534406186` on bc140 was consumedFAIL before UI: the separate shallowQA clone lacked APP747, consumer383/85 and Q4f311 objects. Local shared Git storage had hidden this. One fixed `preflight-objects` command now fetches only those four exact SHA refs from origin with `--depth=8 --no-tags --no-recurse-submodules --no-write-fetch-head`, under the existing supervisor/original workEnd/21min floor, before the unchanged23-test preflight. There is no all-ref/tag/full-history fetch or HEAD checkout. Depth1 was tested for availability but cannot satisfy the existing APP→BASE ancestry control; the final depth8 separate-store test confirms requiredBASE as well as exact files, unchanged HEAD/refs, no alternates and badSHA failure.

Only the deliberate CRLF model true-arm removes inherited GIT_CONFIG_COUNT/KEY/VALUE injection; the actual private canonicalLF checkout policy remains unchanged. Entry fixture temp/root and deletion-parent checks use realpathSync; runtime fixed-argv equality and all exit/cleanup criteria remain strict. Mac actual failures showed FAIL/phase.jsonENOENT without individualstderr; the /var→/private/var alias explanation is source-conditioned, not retrospectively proven. OriginalR1 failures remain FAIL. Every entry fixture now retains original supervisorJSON/stdout/stderr plus phase or explicitmissing-phase under the already uploaded parentproofmap before temporary cleanup, so futurefailure causes remain inspectable. No watchdog/helper fallback or budget/criterion relaxation is added.


## Navigator portal focus child

The original R2 three-platform failures remain retained. Consumer d711 replaces the impossible Writer-ancestor condition with the source-qualified single Writer body-portal observer. Current-heading, actual typing, history, save/reopen, both routes, all clocks and Spreadsheet448 bytes remain unchanged. The separate consumer delta and this binding assembly require peer closure before any new allocation. No automatic retry.

Independent consumer closure:26619c3b, receipt926905f2c66e9ec43342629abe444653fdbf7094e13cdab3c8726b5385c5b21c. This assembly changes only consumer bytes/source/review bindings and complete inventory; the parent, workflow, full-case preflight, clocks, four-source fetch policy, fixtures and Spreadsheet448 remain unchanged. Actual browser acceptance remains open.

43a source review rejected a stale consumer-module SHA in authority/template. The child binds the actual307e consumer everywhere and adds its positive/stale-SHA negative. Mandatory preflight now runs24 checks. QA checkout depth16 keeps BASE within the ninth history entry; APP fetch/checkout and fixed four-object fetch remain depth8. Original43a source finding is retained; no host used that pin.

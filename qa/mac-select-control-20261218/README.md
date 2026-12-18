# Disabled synthetic Mac SELECT control

Import-only API: `runMacSelectControl({browser,output,budget,allocation})` from
`control.mjs`. Importing starts nothing. There is no browser launch, server,
workflow, CLI execution entry, application build or product route. Default
`request.disabled.json` is false/null. Root owns any reviewed fresh allocation,
the existing Browser and its eventual close. Current runtime status: **NOT RUN**.
The two original Mac failures and #448 acceptance criteria remain unchanged.

## Fixed inputs and honest boundary

The static about:blank fixture contains exactly one native SELECT/form and the
ten English options from APP747f's actual Mac context-7 field. `pins.json` binds
APP747f source hashes, actual label provenance and the option list. It contains
no app script, origin, SDK, model, inline handler, external asset or iframe.
`page.setContent` is used exclusively to initialize this synthetic document.
Every state requires about:blank, the exact fixture HTML, no script nodes, one
form/field, expected options, connected target and actual document focus. A
successful control is not application or native desktop acceptance.

The source-qualified transport hypothesis is recorded in
`docs/tests/448-mac-diagnostic-actual-20261218/receiver-packet-review.json`:
Playwright 1.62.1 adds `commands:["moveUp"]` to Chromium Mac ArrowUp. The proposed
neutral public CDP packet changes only that command array. No private Playwright
method/prototype, DOM event dispatch, selectOption, value/model/focus setter,
clipboard, OS API or alternative key is used.

The actual loaded public Playwright-core module is bound before any context:
ten fixed entry/bundle/package/protocol/type files are hashed, the public module
is imported from that qualified real path, and `browser.browserType()` must equal
its actual `chromium` object. Version, module hashes, full QA lock SHA, browser
version, renderer platform/user agent and fixture/body hashes/state are retained.
This is the used entry/bundle contract, not a second npm/package audit.

**Lock input:** the expected QA lock is canonical
`b1e3d12f6a0bd6784e17fa8de848f34ea346a781:pnpm-lock.yaml`, SHA256
`e33a6acff9e7bf90729d0993f3613aada071d1101ddeec647c6e15c1c7ef7f53`.
This authoring branch's main75 project lock is different and is deliberately
rejected. The parent must bind its actual installed QA lock and qualified module
to the reviewed pins; do not silently substitute main75 or relax the lock check.

## Required sequence

1. A fresh own context uses the fixed SELECT. The same stable-center physical
   pointer pattern as Q4 performs exactly one click after two source/visible/
   topmost/bounds observations 100 ms apart. Actual pointer target, trusted
   pointerdown, coordinates and SELECT focus are required before keys. No retry.
2. **A:** normal public Playwright ArrowUp, ArrowUp, no Enter or intervening
   verification RPC. It must reproduce trusted SELECT key delivery with en-US
   unchanged and no input/change. A successful normal selection is unexpected:
   STOP, without B or product input; the proposed transport cause is not isolated.
   Close A before creating the next context.
3. **B:** a separate fresh identical context/pointer obtains its own public
   `context.newCDPSession(page)` and target-info receipt. Send exactly two fixed
   `Input.dispatchKeyEvent` raw ArrowUp down/up pairs, keycode 38, modifiers zero,
   down `commands:[]`, no Enter. Require en-GB after the first pair and nl-NL
   after the second, each with actual trusted target/focus/input **and** change
   events. There is no extra RPC/journal between a down and its up.
4. Persist raw states before assertions. Any unexpected value, target, focus,
   event, source, transport, lifecycle or guard result stops; no guessed key,
   fallback, second attempt or application route follows.

The only success label is `PASS_SYNTHETIC_MAC_SELECT_CONTROL_ONLY`. A later app
route would still require separate source review, allocation and unchanged
locale-only save/fresh reopen/subsequent-input/XML acceptance. It is not here.

## Parent contract and cleanup

`output` is fresh/nonexistent. `budget` is the parent's original
`{check(),workDeadlineMs,cleanupDeadlineMs,signal?}` with at most ten minutes
remaining. `allocation` supplies explicit scope, darwin platform, exact output,
`stopAtUTC` equal to the original cleanup deadline, runtime `manifestSHA256`,
`repositoryRoot` (read-only Git APP747f objects), `playwrightCoreRoot` (already
installed canonical 1.62.1), and `lockPath` (actual pinned installed QA lock).
The parent supplies authorization separately in `.local`; the disabled request
is never edited into authority. Runtime hashes are rechecked at the end.

All calls share the original work clock. Failed-state capture/read+journal has a
750 ms cap **within** that work clock, before cleanup; no input is retried and
diagnostic errors cannot replace the original primary error. Context and CDP
creation promises are tracked even if they resolve late. Cleanup first closes
known own resources, then accounts for late creation within the *original*
cleanup reserve. Unresolved creation/failed close is explicit and cannot produce
a closed/PASS claim. A failed close is not retried as a later success. Root must
still close its Browser, including after any unresolved late creation report.

Each context denies all network/WS and service workers; attempted traffic fails
the control. Raw event buffers cap at 96 with explicit overflow, eight error
strings, 64 KiB HTML and fixed option/value limits. HTTP/WS evidence caps at 16
entries with total-attempt counters. Two contexts/four neutral packets and fixed
state reads bound the intended case. The consumer never closes a shared Browser.

## Author checks only

With existing local dependencies, no install or browser:

```text
OOS448_CORE_ROOT=/absolute/already-installed/playwright-core
OOS448_LOCK_PATH=/absolute/canonical-QA-b1e3/pnpm-lock.yaml
node --test qa/mac-select-control-20261218/review.checks.mjs
node --check qa/mac-select-control-20261218/control.mjs
```

Tests use the actual packet, acceptance, observer, stable-pointer, cleanup,
failure-retention and module-byte functions with fakes. They are pure controls,
not actual Mac input. Two setup failures are retained: the wrong main75 lock was
correctly rejected; then VM fake transport returned cross-realm arrays without
Playwright-like serialization. The test fake now JSON-serializes those results;
runtime criteria were not relaxed. Final results and hashes are in `review/`.

No host/CI/GET/browser/app/GUI/capture/clipboard work was performed. Root is sole
allocator. Today's wind-down is 15:10 CET, evidence/cleanup 15:20, hard stop
15:30; no automatic continuation or execution permission is conveyed by a push.

## Narrow Astra proof-validator closure — runtime still NOT RUN

The 87ea source review found two real false positives despite its 45 passing
author controls. Actual prior functions accept both review countermodels: A's
key values en-US → en-GB → en-GB → en-US with no input/change, and B's input/change
at en-GB *before* keydown already at en-GB. Both countermodels are now explicit
negative tests, with the original 87ea functions loaded unchanged to demonstrate
the old acceptance. No host or control input is used for these tests.

A now requires every keydown/up value to remain en-US. B requires exactly
keydown(previous) → input(target) → change(target) → keyup(target), without extra
or reordered events. Every event must identify the same actual owned SELECT,
focused/connected target and field, stable about:blank/document focus and no
modifiers. Passive event rows now distinguish `ownTarget`, `targetFocused` and
`targetConnected`; a foreign SELECT's identical tag cannot qualify. Any different
sequence is FAIL/inconclusive, not permission to load the app or weaken criteria.

The label-provenance JSON path is corrected to actual
`contexts[ordinal=7].localeDiagnostics[1].observation.dom.rememberedSelect`.
All ten labels/values, source/tool hashes, fixture, default-disabled request,
packets, action sequence, clock, module identity binding and cleanup stay the
same. A direct prior/current function comparison covers every exported function
other than the two validators and the passive observer. `review/controls.tap`
and the original receipt remain historical 87ea proof; the new closure log and
receipt are separate. The same peer must review this immutable delta before any
separate root allocation.

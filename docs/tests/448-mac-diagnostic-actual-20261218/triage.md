# #448 Mac diagnostic: actual selection/submission boundary

Run 50264074143/a1, job 155029617219, APP747f/c7bc and QA b1e3d12f/c6e18772.
The original FAIL remains FAIL. Only the existing local artifact 17211871986 was
read (610650 bytes; SHA256 7da1c9d80fe8c0320753aee1d7a4856385d6d081d53b20f0798c02f1b170dd89).
Whole ZIP hash and 67 CRCs pass. The independent peer owns the broader artifact
acceptance audit; this receipt specifically qualifies the diagnostic timeline.
No GET, new job, app/input operation or consumer/product edit was performed.

Both diagnostic reads are RECORDED: 44 rows immediately after the three keys,
52 at failure, zero dropped/pending rows and zero observer errors. Consequently
the absence of locale input/change events within this observed interval is not
explained by an overflow. The complete bounded original context-7 observations
are retained in `context7-observation.json`; `receipt.json` provides indexed
timeline rows, source/binding and hashes.

| Actual renderer time (ms) | Recorded event/state |
| --- | --- |
| 2384.0–2385.5 | First trusted ArrowUp down/up targets connected, focused SELECT; value en-US. |
| 2389.2–2391.3 | Second trusted ArrowUp down/up targets the same focused SELECT; still en-US. |
| 2392.3 | Trusted Enter keydown on SELECT, still en-US; no stuck Ctrl/Meta/Alt/Shift modifiers. |
| 2392.8 | Trusted FORM submit; SELECT still connected/focused and en-US. |
| 2397.9 | Exact dialog removal; SELECT disconnected and still en-US. |
| 2398.9 | Enter keyup on DIV after removal. |
| 2401.9 | Direct post-key read: zero dialogs/selects, remembered SELECT disconnected/en-US. |
| 10440.4 | Failure read after original 8-second locator timeout: same URL, same QA448-locale-only.xlsx tab, one active pane, no dialog, remembered SELECT still en-US. |

There are **no input or change events**. Q4's retained event tail independently
records a trusted SELECT pointerdown/click, both ArrowUp key pairs, Enter,
then a trusted BUTTON click at (0,0), without another physical pointer action.
Thus this was not a Mod+1 failure, an initially missing SELECT, a lost SELECT
focus, a modifier leak or a recorded route/tab replacement. The earliest failed
input assumption is that these two ArrowUp presses commit the desired nl-NL
selection in this Mac runner configuration. They demonstrably do not here.

The subsequent Enter activates a submit path and the dialog disappears. Source
`GetalVenster.tsx` binds form onSubmit to `toepassen()` and closes after success;
its SELECT onChange alone sets the new locale/changed flag. `getalopmaak.ts`
emits no region operation when the locale has not changed. The timeline is
consistent with implicit default-button submission of the unchanged en-US
dialog. Invocation of the internal React/API/no-op path itself is a source
inference; it was not directly instrumented. Why the Mac native control did not
commit the arrows is not established by DOM events and is not an application
bug claim.

The first ten actual XLSX outputs are retained; both original-locale cases still
report PASS. No locale-only XLSX was saved and none of the new arm's nl-NL
fresh-reopen/subsequent-input acceptance was reached. Seven contexts closed with
empty cleanup errors; those recorded browser closures are not native app
normal-exit evidence. No expected values, saved XML requirements or FAIL status
can be relaxed on this evidence.

## Smallest justified QA correction proposal — not implemented

Correct the diagnostic expectation/classification: a missing SELECT after Enter
is the consequence of a submit/removal after a **noncommitted locale selection**,
not evidence of failed Mod+1/open or a product failure. A functional Mac driver
must require actual nl-NL plus the intended trusted change while the dialog is
still present before issuing an explicit apply/submit action. If arrows leave
en-US unchanged, stop with `SELECTION_NOT_COMMITTED`, retain proof and do not
submit or silently accept en-US. This is a more precise failure guard, not a way
to pass the new acceptance arm.

An assertion-only correction cannot complete the desired locale change. A
replacement real-user Mac SELECT interaction needs a separately reviewed,
bounded control qualification before the full continuation. These bytes do not
prove that Home, Tab, Space, a type-ahead character, more arrows or another input
route works. Do not select one adaptively, retry an unknown state, use
selectOption/DOM/model setters, reopen the closed dialog as a fallback, or change
the expected region. Any future pre-Enter verification changes the original
three-call diagnostic sequence and therefore needs a new exact review/freeze;
the diagnostic child and both old FAILs stay immutable. There is no execution
allocation or implementation authority in this proposal.

## Final bounded public-contract check

The existing QA lock binds Playwright/core 1.62.1. The locally installed 1.62.1
public type documentation was read without installation, network or execution;
its package/type/QA-lock hashes are recorded in `contract-limit.json`. The one
assessed route is the already-used public `keyboard.press`: its contract provides
key down/up dispatch. It does not promise that this Mac native SELECT commits an
option from those events. The actual probe demonstrates that distinction. The
separate `selectOption` API directly selects options and triggers input/change;
substituting it would change the agreed real-key/trusted-change acceptance route.

No alternative real-user Mac SELECT interaction is qualified by this bounded
source/contract evidence. This does **not** assert that no such route can ever
work. Final status of the additional Mac locale-only continuation is
**DELIVERY_NOT_QUALIFIED**. The first ten outputs and original-case PASS subsets
remain; the overall Mac FAIL, unknown underlying native-control cause, unchanged
nl-NL acceptance criteria and lack of new allocation remain explicit. No further
driver, fallback, product issue or test run is introduced.

## Additional bounded receiver/packet source review

Q4's actual four ArrowUp event records contain no `defaultPrevented` property.
All eight diagnostic ArrowUp capture/microtask rows still have eventPhase 1 and
dispatchEnded false. Thus neither ledger proves final default cancellation, nor
its absence. The reviewed APP747f receivers also do not identify a cancellation:
generic `useSneltoetsen` excludes dialog targets before preventDefault;
`RekenbladExtra` requires Ctrl/Meta and guards dialog/text targets; the Excel input
handler requires modified Enter on its intended INPUT; and `Paneel` prevents
default only for Escape. This is a bounded receiver review, not a proof that
every possible app/vendor listener is innocent.

There is a concrete transport differentiator in locked Playwright 1.62.1:
`macEditingCommands` maps ArrowUp to `moveUp:`. Chromium `_commandsForCode` strips
the colon and sends `commands: ["moveUp"]` with Input.dispatchKeyEvent on Mac.
Enter's `insertNewline:` is filtered from that command array. The implementation
and raw-packet builder are hashed/excerpted in `receiver-packet-review.json`.
These are source-derived packets, **not an actual retained protocol trace**.
The relationship to the observed SELECT failure remains a hypothesis.

Exactly one source-grounded alternative is reviewable as a **proposal**: the
public Chromium CDPSession API, already typed by this same locked package,
supports Input.dispatchKeyEvent with an explicit `commands: []`. Use the same
raw ArrowUp down/up packet fields as the source, changing only that editing
command array. This is browser input through a public protocol, not a private
Playwright patch, DOM dispatch/value setter, model call, system keyboard harness
or native app acceptance. It is not implemented or qualified here.

Before any product input, a separately reviewed/allocated synthetic SELECT
control would need all of these conditions on the same Mac/Chromium/clock:

1. A fixed plain SELECT/form with the exact source's ten option values/labels,
   initial en-US and passive observation only. The existing physical pointer
   qualification must prove the intended actual SELECT focus/hit/identity.
2. A fresh baseline using normal Playwright ArrowUp twice must reproduce the
   noncommit with no app handlers. If it does not, STOP: the proposed transport
   explanation is not isolated; do not route around an unknown app receiver.
3. A separate fresh identical control using only the fixed public neutral CDP
   down/up pairs must produce en-GB then nl-NL, actual trusted key/input/change
   events on the intended focused SELECT, stable context, and no submit.
4. Retain the exact own-target session, sent packets and actual event/value
   receipts. Every failure, partial delivery or unexpected outcome stops before
   app input. No alternative key, adaptive fallback or repeated attempt follows.
   Close the owned control context and detach only its CDP session within the
   original cleanup reserve.
5. Only after that control's review and explicit root authorization could a fresh
   product arm use the fixed qualified route and the original explicit OK,
   locale-only save, fresh reopen, subsequent input and strict XML requirements.

This gives a concrete, narrow experiment design, not an expectation reduction or
an execution request. Until such actual control evidence exists, status remains
DELIVERY_NOT_QUALIFIED; there is still no demonstrated replacement route or
proven product/native-control root cause. All old failures stay unchanged.

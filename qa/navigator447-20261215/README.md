# Navigator #447: import-only browser consumer, disabled

Product `f8687bf94a09c60413b452e642af52d51a36728a` is unchanged. No build,
browser, GUI, CI host, download or live allocation was started. The previous
source/fixture gap record remains immutable at `4b6ae738`; arbitrary Wheel /
viewport-point acceptance remains **NOTQUALIFIED**.

## Qualified fixture and public observations

`fixtures/three-headings.docx` has 27 synthetic paragraphs and three real
level-0 headings: NAV447 ALPHA, NAV447 BRAVO, NAV447 CHARLIE. Native
`YrsSession.headings("body")`, joined to actual native paragraphs, verifies
those names and levels; no heading array is injected into the lookup helper.
See `fixture-native-qualification.json` and `ui-fixture.json`.
The original 600/3,000-paragraph benchmark inputs still have zero actual
headings and are not used for the UI case.

The case uses the public View / Navigator button, then clicks a unique
heading label and presses Enter. The production Enter handler requests real
document focus; the case passively verifies the focused Writer input before
each body key. There is no DOM focus setter, editor hook or SDK model setter.
Current heading readback uses `.nav-rij.is-huidig`; `.is-gekozen` is retained
only as a separate observation and is never the current-heading oracle.

The limited sequence is: real BRAVO selection/Enter, original clean baseline,
one Q key in that heading, current-marker readback, Undo/Redo, document start
and end, Save, fresh isolated context reopen, and another Save/readback.
Non-Apple uses Control+Home/End; Apple uses the existing source-qualified
Command+Up/Down route. The source callback for arbitrary scrolling is
unchanged and is not accepted by this case. Automatic canvas glyph pixel/OCR
fidelity is also not claimed; original screenshots are retained for review.

Saved and reopened DOCX files are checked independently as OOXML: all 27
paragraph texts, the exact Q insertion in BRAVO only, and the same three
heading positions/levels. The oracle includes tabs/line breaks, inherited
outline styles and rejects unexpected blocks/deleted text/non-plain fields.
Undo/Redo checks the visible heading states; the final exact text oracle does
not claim a separate saved-body snapshot at every intermediate history step.

## Parent interface and authority

`consumer.mjs` exports only:

```js
await runNavigator447({
  browser, url, fixture: { path, sha256 }, output,
  budget: { workUntil, cleanupUntil }, // Existing parent's absolute epoch-ms clocks.
  allocation: {
    runNavigator447: false, // Default remains DISABLED; root supplies later authority.
    build: { cwd, outDir, receiptPath, source, tree },
  },
});
```

Only `/` or `/office/` on a loopback HTTP server is allowed. Use exactly the
same fixed fixture and 1400x1000 viewport for both routes. The output must be
a new leaf directory and must not overlap built output. The parent owns the
browser, server and build. The consumer calls the existing `verifyBuildReceipt`,
checks the exact source blobs, and joins the served entry response to the
frozen HTML hash. It creates no controller, browser process, build or nonce.

Work never receives a new clock; cleanup uses the parent's existing reserve.
The current scope's cleanup deadline is capped at 15 December 15:00 CET.
It retains an initial report before browser actions; HTTP/WS attempt ledgers,
focus/current/chosen/dirty milestones, screenshots, source/saved DOCX and
errors with stacks are retained. External HTTP and every WS attempt are
blocked and recorded. Both own contexts must close; the supplied parent
browser is never closed. Unresolved creation/cleanup is a failure, not a
successful zero-resource or native lifecycle result.

A real combined source containing #447, current full frontend receipt,
reviewed allocation, matching parent clocks and an available root-owned
browser are still needed. All UI steps, platform behavior and cleanup on a
real browser remain **NOTRUN**. No whole-app performance result follows from
this case. #447 remains outside the frozen #443/#444 round until root intake.

## Preparation checks only

```powershell
node qa/navigator447-20261215/check-preparation.mjs
node qa/navigator447-20261215/checks.mjs
```

The first checks 19 exact source files and the actual native fixture headings
against the current production edit-WASM. The second runs pure request,
default-disabled, OOXML and source guards. It invokes no enabled browser case.
A PASS from either command is not browser/native acceptance.

The updated user stop supersedes 15:20: wind down from 14:40 CET, retain/push/cleanup by 14:50, all own work stopped before 15:00; no automatic continuation.

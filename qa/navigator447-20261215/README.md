# Navigator #447: disabled browser preparation

No executable `runNavigator447` consumer is presented as ready. This is the
concrete gap alternative to a broader harness, following the integration
coordinator's preparation-only instruction. Product commit `f8687bf9` is
unchanged; no build, browser, GUI, CI host or download was started.

## Available public observations

- The workspace file input opens a file via the normal production path.
- `.tw-navigator .nav-label` buttons show the heading text. Clicking chooses
  a heading; **Enter** additionally requests document focus through the
  production handler. A click alone is not proof of editor focus.
- `.nav-rij.is-huidig` is the actual current-heading display. The treeitem's
  `aria-selected` and `.is-gekozen` describe the chosen Navigator entry, which
  can differ from the current cursor/scroll heading. They are not a substitute.
- Browser Save/Save As and downloaded DOCX XML can independently verify the
  exact edited paragraph and heading and a later fresh-context round trip.
  The existing #366 probe demonstrates that route, but uses private test-build
  hooks for its live body/caret checks and cannot be borrowed unchanged.

## Concrete gaps

1. The two delivered performance fixtures have **zero actual native headings**.
   Their benchmark supplies a synthetic heading-ID array to an isolated helper.
   Reusing those documents to accept an F5 heading tree would be invalid.
   `check-preparation.mjs` verifies this with the pinned production edit-WASM.
2. The scroll-follow handler resolves the paragraph at viewport center-x /
   top+80 through `getPositionAtPoint`. The reviewed source does not expose
   that source-linked paragraph anchor in the Navigator DOM. A scrollTop value
   alone does not identify a paragraph when layout/fonts vary. Merely checking
   that `.is-huidig` agrees with `aria-selected` would test one derived display
   against a different, potentially stale selection state.
3. There is no qualified public **independent expected heading at a scroll
   target** in the existing fixture/consumer contract. This is not a claim
   that public UI testing is impossible. A small fixture with real headings and
   public visible anchors needs to be frozen, and its visible scroll target
   qualified without a private editor hook or a model/focus setter. The saved
   DOCX oracle can close the edit location and reopen checks but cannot by
   itself prove which paragraph was at a prior viewport point.

## Small next preparation boundary

Freeze one synthetic DOCX with unique real heading names, source-derived
paragraph/style expectations and deterministic visible anchors for both `/`
and `/office/`, at the same viewport. Qualify how an actual public UI action
reaches those anchors and how focus/readback is observed. Then implement the
requested `runNavigator447({browser,url,fixture,output,budget,allocation})`
as an import-only consumer with explicit default-off authority and the
parent's existing work/cleanup clock. It must retain outputs before actions,
use real keys, check current/chosen headings separately, and verify exact XML
after edit, Undo/Redo, Save and fresh-context reopen. Matched performance
claims would need a separate baseline/candidate comparison.

No callable stub, new controller, private API route or automatic execution
request is added. These gaps do not reopen the passed source/engine checks
and do not change the frozen #443/#444 candidate.

Run the offline source/fixture checks only:

```powershell
node qa/navigator447-20261215/check-preparation.mjs
```

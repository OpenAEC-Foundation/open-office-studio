# Presentation object browser checks — 10 December 2026

Status: **PREPARED / EXECUTION DISABLED / FUNCTIONAL RESULTS OPEN**.

Scope is a bounded QA contribution to existing open issues #80 and #20, not their complete acceptance. No product file changes, new issue, issue status change, app build, SDK initialization, browser start, native host, artifact download, external message or system clipboard access is part of this preparation.

## Source and input

Product intake: `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree `a7c901fc4462c70667e40012f157b606eccea3c0`, 2026.50.1. `source-intake.json` retains the actual issue bodies and canonical Git hashes of the relevant UI/clipboard/group/image/alignment/save-route sources. Any relevant source change is a hard prelaunch stop requiring review. Root will provide the one combined production output and its exact source/tree/route/lock/receipt. The consumer contains no builder, Vite development route, React-fiber discovery, editor/API call, model setter or live feedback request.

`fixture.pptx` is synthetic OOXML assembled from the bundled blank presentation without loading any editor or WASM: three unrotated, unflipped labelled shapes with distinct coordinates, text, bold and fills; two separate 16×16 PNGs (red and blue) at distinct positions. A third green PNG is the replacement input. `fixture-oracle.json` pins every fixture package member and the independently read drawing/media model. The generator is reproducible and is not the application implementation.

## Planned cases, not yet run

1. Import, actual canvas pointer focus, one text input commit, genuine browser Save/download, Undo/Redo and fresh browser-context import plus another download. These are mandatory driver preconditions before object cases.
2. Select all three shapes in Objects and position, align their left edges relative to selection; use one Ctrl+Z and Ctrl+Y with real canvas focus. A separate three-width equal-spacing case and a single-image slide-relative center case have explicit numerical expectations and unchanged controls.
3. Group exactly Shape A/B using the real chooser; Cancel must leave all objects unchanged. Save/reimport the group, check both members' world coordinates and all three untouched controls; use the real Ungroup chooser, save/reimport, check restored world coordinates and media. Equivalent group-local coordinate frames are evaluated as world coordinates, not mistaken for changed geometry.
4. Cancel crop/alpha edits, then apply red-only 10% left/20% top crop and 25% transparency. Blue and all shapes are controls. Replace red media with exact green bytes; preserve blue media, geometry and crop/alpha through save/reimport.
5. **Text inside one shape only:** actual Ctrl+X must remove the selected text and populate the isolated page Clipboard API mock. Actual Ctrl+Z/Ctrl+Y and Ctrl+Shift+V (the app's documented plain-text paste route) are checked against saved target XML. This is not whole-object clipboard acceptance.
6. **Explicit Copy slides/Paste slides only:** real UI buttons, page-local mock clipboard, second slide exact five-object/drawing/media preservation, save/fresh reimport. This is not cut/paste of selected objects.

Whole selected-object cut/copy/paste remains **NOT DEMONSTRATED**. The app source describes text-only copying for a selected text shape and the SDK text-cut route, but source inspection alone is not a functional unsupported verdict. Native OS clipboard and transfers to other applications are deliberately outside the mocked browser claim. Grouping and picture-edit dialogs explicitly warn that the presentation reloads with a new undo history; no undo-across-reload claim is substituted for that contract.

The independent ZIP/XML oracle follows presentation relationships, resolves every picture's image relationship and hashes actual media. It compares all text runs in the target paragraphs, per-character bold, fills, geometry, group children, crop/alpha and untouched drawing controls. Extra target runs, metadata text, broken/external relationships, duplicate IDs, wrong namespaces and changed media cannot supply a PASS. This bounded unrotated/unflipped synthetic oracle is not a full OOXML/layout/font/render acceptance claim. Actual screenshots must still be inspected after an authorized run.

## Disabled execution and source separation

CLI (only after root review and fresh allocation):

```
node qa/presentation-objects-20261210/run.mjs REQUEST.json REQUEST_SHA APP_ROOT OUTPUT_DIR BUILD_RECEIPT QA_ROOT/.local/UNIQUE_OUTPUT
```

`request.disabled.json` has no authority, source, output or clock pins. It fails before dependency import, server or browser start. The live request must bind the clean QA commit plus `files.json` SHA and the exact production app commit/tree/lock/receipt/verifier. `scripts/writer-proefbuild.mjs:verifyBuildReceipt` checks the complete existing production inventory before and after cases. External libraries resolve only inside the qualified app checkout's node_modules; no QA dependency fallback or second install happens in execution.

Root supplies the separate reviewed own-command supervisor. No second process manager is included. The runner requires `PRESENTATION_OBJECTS_SUPERVISED=1`, the actual parent PID in `PRESENTATION_OBJECTS_PARENT_PID`, and the same absolute expiry in `PRESENTATION_OBJECTS_EXPIRES`. These are lane checks, not independent proof of tree cleanup. Browser/context/server close receipts remain mandatory and timeout/unknown cleanup must remain FAIL.

One original clock: at most 15 minutes total, normally 12 work / 14 cleanup / 15 finalization. No reset per context, save or stage. Work stops by 15:35 CET, cleanup by 15:40, expiry by the user hard stop 15:45 on 10 December. No new case set starts after 15:25. The outer supervisor clips pending launch/close operations. There is no implicit retry, new build, host or auto-resume.

The local static server serves only exact hashed output files, GET/HEAD, at the exact production route. Context interception denies all foreign HTTP, unqualified paths/queries and every WebSocket. Service workers are blocked. Blob URLs are used only by the app's local package/image/download mechanisms. The page Clipboard API is mocked at the browser boundary; unexpected browser-native copy/cut defaults are prevented, clipboard `execCommand` is forbidden. No system clipboard read/write is used or claimed.

## Preparation checks and remaining gates

`node qa/presentation-objects-20261210/contracts.checks.mjs` runs pure fixture/oracle/authority/egress/isolated mock checks only. Own offline frozen-lock installation reused 298 packages, zero downloads, scripts disabled. No SDK/WASM, browser, frontend or app package was initialized/built. Full project typecheck is not changed by these standalone MJS QA files. The explicit `contracts.checks.mjs` name does not match Vitest's normal `*.test.*` / `*.spec.*` discovery.

Functional browser behavior, actual output identity, screenshots, cleanup and Windows/Linux/macOS native behavior are all pending. Root owns the one production build, allocation, combined review and platform ledger. Existing original #403 failures and research outcomes are untouched; this task makes no #403 claim.

## Browser platform mapping (source-qualified, runtime pending)

Ordinary actions use Playwright `ControlOrMeta`. The exact pinned SDK navigation function `xn` maps either Meta or Control plus Home/End to storyStart/storyEnd. Meta+ArrowLeft is only lineStart, so it is not substituted. Windows/Linux text selection therefore uses Control+Home / Control+Shift+End; macOS browser uses explicitly qualified Meta+Home / Meta+Shift+End. `source-intake.json` retains the exact module/fragment hashes and pure function checks. The actual browser navigator.platform and UA are retained and checked against the allocated host before input; a mismatch or Tauri presence stops. This source qualification grants no browser-Mac or native runtime PASS. Each applicable platform still needs its own actual execution on the same product pin.

## Q3 actual failure and narrow legacy precondition repair

Q3 Linux source d4ae9aeb / QA41522529 ran both root and hosted routes. Both first saves and fresh reimports preserved all five objects, images and geometry; then both stopped before the first edit on the incorrect worker-textarea focus predicate. Both original reports remain FAIL, with no product cause asserted. `q3-failure-evidence` preserves the two reports/PNGs/downloads byte-for-byte; both PNGs were independently viewed. The old report did not record individual activeElement predicates.

Actual app source explicitly uses legacySyncApi. The pinned legacy MCMF SDK stage is a focusable DIV role=application with keydown handler Vs, and pointer handling calls that stage focus. The worker ET3 textarea is not this route. The corrected passive DOM check requires the exact canvas-owned legacy stage and the target Shape A dashed text outline at the expected bounds, with a bounded 2-second settle and an observation receipt on both success/failure. It neither focuses nor changes application state. The preflight uses one real Q keydown over the selected story because legacy input consumes keydown, not keyboard.insertText on a noneditable DIV. Exact target Q / Undo-original / Redo-Q and every untouched-object/media oracle remain mandatory. No alternate product action, case skip, clipboard fallback, product fix, retry or new allocation is included.

## Q4 replacement + first Undo observation and alternate append preflight

Q4 Linux and macOS, each root/hosted route on exact C1 d4ae9aeb, qualified the actual legacy focus and saved Q correctly. The first genuine Undo then saved an empty Shape A rather than ALPHA BRAVO. All four raw route results remain FAIL in q4-replacement-undo-evidence; every raw own member was matched to the once-downloaded original artifact. Independent XML/media checks confirm only slide1.xml changed for the Q and empty states, with the other four objects unchanged. All four original PNGs were viewed.

The SDK character path calls deleteText for a nonempty selection followed by insertText, and the snapshot adapter expects two mutation notifications in that case. These two source mutations do NOT establish an exact number of Undo groups, nor prove this observed replacement behavior correct or identify its cause. No product history fix, worker-echo claim, additional Undo attempt or case skip follows.

Root approved a smaller alternative DRIVER preflight: the same pointer-qualified Shape A, an explicit source-qualified storyEnd WITHOUT selection, and one real Q keydown. Required saved text is ALPHA BRAVOQ with inherited bold12, one actual Undo must restore all original objects, one Redo must restore the appended state, then real save/fresh context import. Original replacement+one-Undo evidence is not turned green by this alternative. Every later object/clipboard/group/history case, exact package oracle, source/receipt/network/clock/cleanup gate remains unchanged and mandatory. This code is disabled pending root review and a fresh separate allocation.

## Q5 valid subsets and exact reference-combobox selector

Q5 C1 d4ae9aeb / QA c03d4c00 ran root+hosted routes on Windows, Linux and macOS headless browsers. All six whole reports remain FAIL at exact getByLabel(Relative to) before choosing Slide. q5-selector-evidence retains 114 raw route files and the independent audit: fourteen real saved PPTX checkpoints per route, 84 total, match full expected drawing/media models for append/preflight, one Undo/Redo, fresh import, left alignment and unequal-width equal distribution. Three distinct OS PNGs were viewed; each hosted PNG is byte-identical to its OS root PNG. Native acceptance is not implied.

The product wraps the SELECT and its two options inside the Relative-to label. The pinned Playwright1.62.1 getElementLabels/elementText source recursively reads child text; exact Relative to alone is not that full label text. The visible dropdown exists on Selection, with Image Red selected, so this is not evidence of a missing product control.

The only selector correction is exact dialog -> exact Align and distribute group -> exactly one combobox. Exactly two option values/texts (selectie/Selection, dia/Slide) and initial selectie are mandatory; exactly one UI selectOption(dia) must return dia and read back dia. Missing/wrong/duplicate group, control or options, wrong baseline and failed readback all stop. No fuzzy label, alternative control, fallback, timer or oracle change is introduced. Existing slide-center coordinates, one Undo/Redo, saved/fresh XML/media and all later group/image/clipboard cases remain mandatory. No new browser/host or dispatch is authorized by this preparation.

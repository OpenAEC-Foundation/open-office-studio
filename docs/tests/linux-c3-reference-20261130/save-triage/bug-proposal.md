# Proposed bug: Presentation native PPTX save can fail in pptxrenderer_saveBytes after a title edit

This is a proposal for integration ownership, **not a registered issue or a
deterministic reproduction claim**. One independently observed native save failure
blocked #399 acceptance. There is no separate user report of this exact error.

Environment: C3 `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280`, tree
`10d9689f84d53f30118a1a5f06a8dd086a5d9854`,2026.48.2, ordinary Suite DEB on
disposable Ubuntu22.04/Xvfb/WebKitGTK2.50.4. Actual navigator.platform is
`Linux x86_64`, actual UA is Ubuntu/AppleWebKit605.1.15/Version60.5/Safari605.1.15,
Tauri is present, and both C3 native policy predicates qualify before input.
Office15378994879/ZIP SHA1331ea18e6d00fb369c3c5d4bace083ca173e726fb036738b5667634261c19e2;
DEB SHA f9c69bceeb93ee1274b089a52c24cb4b05a59e23b5799ee3e94e5998d41fbc6b.

Observed sequence (real pointer/keys, no editor/model setters):

1. Open unchanged synthetic [source.pptx](source.pptx) in a fresh native PID.
2. Double-click the actual title, Home/End, CtrlS and independently verify
   [before-saved.pptx](before-saved.pptx): exact title `Een mooi woord`, correct
   title id2/nameTitle1, unchanged other drawing identity/order/text.
3. Press CtrlBackspace once, then CtrlS. This is the first post-delete save in
   the history case; **no Undo or Redo has occurred**.
4. Observe [failure.png](failure.png): title visibly `Een mooi ` with caret,
   dirty document and `Saving failed: Unreachable code should not be executed`
   evaluating `pptxrenderer_saveBytes`.
5. Actual disk PPTX remains byte-identical to before-saved.pptx with the full
   original title. No saved checkpoint/new-process reopen is claimed for this edit.

Failed appPID7463/launcher7462; the prior passed ordinary word control used PID6728.
The original source bytes, serialized before bytes and11 actual pre-save key-event
objects/focus descriptors are **exactly equal** between those two C3 controls.
[passed-word-after.pptx](passed-word-after.pptx) independently contains the correct
saved `Een mooi ` result. Frequency and a deterministic standalone trigger remain
unknown. This is consistent with an intermittent failure, not proof of its cause.

Earlier comparisons:

- C1 native run46398525338 never reached Presentation; it supplies no PPTX save pass.
- C2 native run46413205060 actually saved deletion, Undo, Redo, normal exit/newPID
  and reopened edit for the same decoded source package. All named ZIP member
  contents match C3's input; outer ZIP bytes differ. This does not prove C3 caused
  the new error.
- The five relevant serialization/write-routing source files are byte-identical
  between C2 and C3. Root's separately reported default-template Undo symptom is
  not classified as the same error without its causal proof.

Source boundary on exact C3: editors.tsx462–465 flushes pending input then calls
api.save; the rich-notes wrapper delegates target.save before notes serialization.
opslag.ts81 awaits serialiseer **before** calling bewaar(bytes) at86. Only the
later OfficeStudio.tsx429/438 callback reaches schrijfTerug and
werkbestand.ts145–146's `bewaar_document` invocation. Thus the observed saveBytes
exception is inferred to precede this native write callback. The unchanged disk
bytes support that boundary. **No direct native IPC trace, complete runtime stack
or raw toast DOM was captured**; actual pixels, read-only focus and key events
are preserved. The internal serializer trigger remains OPEN.

Open+closed descriptions checked for Presentation/PPTX save, Undo, saveBytes,
renderer_saveBytes and unreachable. No exact scoped match found. #399 is the
existing word-delete acceptance blocker link; #15 is Save/SaveAs routing, #340
tab-switch Undo focus, #27 templates, #79 notes/view and closed #120 a different
Spreadsheet/formula WASM trap. Do not reopen or bundle those on theme alone.

Proposed bounded acceptance:

- Establish the triggering save state/sequence with this synthetic source; record
  failed and passing controls and repeatability without suppressing the failure.
- Normal title edits serialize to valid PPTX with exact title and unchanged other
  drawing controls; actual native Save, normal exit/newPID and reopen verify bytes.
- A failed serializer must preserve the editable unsaved state and last saved file,
  report failure, and never be labeled Saved. Do not claim success through reload,
  discarded edits, direct model mutation or a driver timeout change.
- Keep the original C3 failure,22 independent PASS cases and platform/package pins;
  verify the correction on one new frozen candidate with separate platform results.

Original [run46425762519](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46425762519)
remains FAILURE. Full proof and inventory are in ../evidence/46425762519 at
4a3b2cfd. This triage made no app/driver change, host allocation or new test run.
The allocation is consumed; remaining Presentation and table cases are NOTRUN.

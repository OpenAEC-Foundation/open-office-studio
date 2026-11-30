## Problem and bounded scope

Native Presentation displayed a PPTX serializer error on Ctrl+S after a title edit,
leaving the document dirty and the disk file unchanged. This records **one
independently observed save failure**. Its trigger is not deterministic, its cause
is unknown, and a regression introduced by C3 has **not** been established.

There is no separate human report of this exact serializer error. It was observed
while independently running native acceptance for #399; it blocks the remaining
acceptance of that issue. This issue covers the serializer/save failure, not word
boundary policy, template defaults, Undo focus, or all Presentation functionality.

## Exact environment and identity

- Open Office Studio Suite2026.48.2, source C3 `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280`, tree `10d9689f84d53f30118a1a5f06a8dd086a5d9854`.
- Disposable Ubuntu22.04/Xvfb, WebKitGTK/WebKitWebDriver2.50.4, genuine native Tauri app. Actual platform `Linux x86_64`; actual UA `Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/60.5 Safari/605.1.15`. Both pinned native-Linux policy predicates qualified before input; UA/platform were not overridden.
- Desktop producer46420878522, Linux job141855423259, attempt1 SUCCESS. Official Office artifact15378994879/813038091B, whole ZIP SHA256 `1331ea18e6d00fb369c3c5d4bace083ca173e726fb036738b5667634261c19e2`.
- Exact member `deb/Open Office Studio_2026.48.2_amd64.deb`,384439298B, SHA256 `f9c69bceeb93ee1274b089a52c24cb4b05a59e23b5799ee3e94e5998d41fbc6b`. Whole archive/member list/DEB and actual installed/running ELF were checked before input;14 source inputs were pinned.
- Native QA [run46425762519/job141872165293/attempt1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46425762519), QA head `ed46e5b7fb004d735496a9b852db520a7e9773e4`, immutable case code `7aa39279f344affbac5f49feb068b17abecc8bd8`. Own synthetic documents/profile only; no local user GUI/data.

## Observed sequence

1. Open the unchanged synthetic [source.pptx](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9235dd784473922b9d598aa65b8de7d0b1783868/docs/tests/linux-c3-reference-20261130/save-triage/source.pptx) in a fresh native app PID. Source SHA256 `d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723`.
2. Double-click the actual slide title, Home/End, Ctrl+S, and independently verify title `Een mooi woord`, exact title id2/nameTitle1, unchanged other drawing identities/order/text. The actual [before-saved PPTX](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9235dd784473922b9d598aa65b8de7d0b1783868/docs/tests/linux-c3-reference-20261130/save-triage/before-saved.pptx) SHA256 is `3767aafa060420897ee6d2395e7e469ed382699dd4a84ac653f14144c4f971f4`.
3. Press Ctrl+Backspace once, then Ctrl+S through the genuine native keyboard route. This is the first post-delete save in the history case: **no Undo or Redo has occurred**.
4. The [actual screenshot](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9235dd784473922b9d598aa65b8de7d0b1783868/docs/tests/linux-c3-reference-20261130/save-triage/failure.png) shows title `Een mooi ` with caret, a dirty tab, and an Error toast: `Saving failed: Unreachable code should not be executed`, evaluating `pptxrenderer_saveBytes`.
5. Independently read actual disk bytes still contain `Een mooi woord`, byte-identical to the before-saved file. The normal saved-state guard times out; no successful saved checkpoint or reopen is claimed for that edit.

Expected: Ctrl+S serializes this ordinary title edit to valid PPTX and persists
the exact intended title without changing other drawing controls. A failure must
remain visible as an unsaved state; the application must not report Saved when
the file was not updated.

## Passing controls, intermittency and limits

The failed history appPID7463/launcher7462 followed a previously passed ordinary
word case in appPID6728. Within this same C3 run, these controls had **exactly the
same original source bytes, exactly the same before-saved bytes, and11 exactly
equal recorded pre-save key-event objects/focus descriptors**. The earlier
[passed-word-after.pptx](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9235dd784473922b9d598aa65b8de7d0b1783868/docs/tests/linux-c3-reference-20261130/save-triage/passed-word-after.pptx) contains the correct saved `Een mooi `.

This is one save failure with a passing matched control, not a repeated or
deterministic reproduction. Frequency and the triggering state remain unknown.
C2 native run46413205060 also passed deletion/Undo/Redo/save/normal exit/newPID
for the same decoded source package. C1 never reached native Presentation. The
five relevant app serialization/write-routing files are byte-identical in C2/C3;
none of this establishes that C3 caused the error.

The run retained **22 independent PASS cases** (Writer body13 and Presentation
first9, including all four former Linux punctuation/emoji failures). This history
case was blocked on Save; **four later cases are NOTRUN**: Presentation repeat,
rapid, ordinary Backspace, and the separate Writer table-caret case. No history
Undo/Redo followed the failed Save. Original overall run remains FAILURE.

## Source boundary: inference before native write

On exact C3, [editors.tsx462–465](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9a9bdbab5692ea444030a2e8e5ba7a9be7e58280/src/editors.tsx#L462) flushes pending input then calls api.save; the notes wrapper delegates target.save before postprocessing. [opslag.ts81–86](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9a9bdbab5692ea444030a2e8e5ba7a9be7e58280/src/opslag.ts#L81) awaits serialization before calling the write callback. Only that later callback reaches schrijfTerug and [werkbestand.ts145–146](https://github.com/OpenAEC-Foundation/open-office-studio/blob/9a9bdbab5692ea444030a2e8e5ba7a9be7e58280/src/werkbestand.ts#L145)'s `bewaar_document` invocation.

The saveBytes toast and unchanged file support a **source-based inference that
this exception precedes the native write callback**. There is no direct native
IPC trace, full JS/WASM stack, or captured raw toast DOM. Toast wording is a PNG
observation; read-only actual focus/key events and actual saved bytes are separate
evidence. The internal serializer cause is OPEN.

## Evidence

- [Full original proof, metadata, failed log and independent review/inventory](https://github.com/OpenAEC-Foundation/open-office-studio/tree/4a3b2cfd4e1d342897c900eeebb5655dab1fcbb2/docs/tests/linux-c3-reference-20261130/evidence/46425762519): artifact15382131695/2824044B, whole proof ZIP SHA256 `2a890d15e2282dd22f7bdc454e71ac364f04419aa990d885950397c725c7e21a`, expiry2027-02-28T13:10:44Z.
- [Bounded source/fixture/keys/history triage](https://github.com/OpenAEC-Foundation/open-office-studio/tree/9235dd784473922b9d598aa65b8de7d0b1783868/docs/tests/linux-c3-reference-20261130/save-triage): actual source and before/after files, PNG SHA256 `e2a3707456c3a15e08c401c92005ddb501ad83a390136945847dbcb04de87605`, focus/key arrays, five source hashes and C1/C2 comparison.
- Nine new native references were sealed before engine cases, SHA256 `2156a677fb0aa60f23161ac921e9910ea0558cace64d68ed590110cbdd8c7491`.27 actual owned normal exits precede the failure; final app7463 required forced cleanup, so no final normal-exit claim. Own app/driver/profile/package cleanup completed inside reserve without residual own processes.

## Acceptance criteria

- Establish and record the triggering serializer state/sequence with this synthetic fixture, retaining both passing and failing controls and explicit repeatability limits.
- The triggering title edit saves valid PPTX with exact title and unchanged other drawing controls; verify actual native Save, normal exit/new PID and independent reopened OOXML.
- A serializer failure preserves the editable unsaved state and last saved file, reports failure, and cannot be presented as Saved. Do not make the test pass by discarding/reloading edits, direct model mutation or lowering save/driver guards.
- Preserve the original C3 failure and22 independent positive cases. Validate a correction on one new frozen source with separate Windows/Linux/macOS/browser results and explicit unperformed controls.

## Duplicate check and coordination

Open and closed searches and relevant descriptions were read for Presentation/PPTX save, Undo, saveBytes, renderer_saveBytes and unreachable; an immediate pre-registration exact pptxrenderer_saveBytes search remained empty. No matching scoped serializer issue was found. #15 is Save/SaveAs routing; #340 tab-switch Undo focus; #27 template defaults; #79 notes/view; closed #120 a different Spreadsheet/formula WASM trap. They are not bundled or reopened on theme alone.

The existing integration chat explicitly accepted registration of this one
observed intermittent bug. #399 remains an acceptance blocker link and is not
closed. Product-fix ownership is to be assigned by integration. This registration
does not authorize a product patch, new host, native retry, or main/publication.

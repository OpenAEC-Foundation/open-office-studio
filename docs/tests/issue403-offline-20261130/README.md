# #403 bounded offline kernel and save-lifetime investigation

**NOT REPRODUCED offline. Cause remains OPEN; no product patch is justified by this result.** The independently observed native C3 failure and matched native passing control remain unchanged.

## Identity and actual execution

- [Issue #403](https://github.com/OpenAEC-Foundation/open-office-studio/issues/403) was read, not changed. Existing native evidence is on `9235dd784473922b9d598aa65b8de7d0b1783868`, registration `f98843b1` in the separate Linux-operator branch.
- Exact C3 `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280`, tree `10d9689f84d53f30118a1a5f06a8dd086a5d9854`; no application source changes.
- Existing local `@betteroffice/pptx` 0.5.1 and exact canonical C3 package/lock binding; runtime JavaScript/WASM hashes in `replay.json`. Reported `wasmVersion()` is `0.0.0`, not independently substituted with the package version.
- One offline Node/Windows child, externally bounded to 90 seconds, completed in **961 ms**, exit 0. No new dependency install/download, browser, native app, CI, VM or app build. The two fixed input arms are source and already-normalized native-before bytes; there are no randomized/repeated trials.
- Two earlier harness setup failures happened before SDK initialization: encoded filesystem URL and guessed JavaScript filename. Their original outputs/envelopes are retained in `setup-failures/`; they are not product failures or kernel trials. The corrected replay resolves the actual existing files and uses canonical Git source bytes.

## Real kernel/compatibility result

The original synthetic source `d3177101…` is opened by the actual core. Its untouched `handle.save()` returns **exactly** the retained native-before bytes, SHA256 `3767aafa060420897ee6d2395e7e469ed382699dd4a84ac653f14144c4f971f4`.

The actual C3 compatibility transform is applied to the hash-qualified original `pptx-react` dispatcher. The extracted dispatcher executes the production word helper and production snapshot-turn helpers against a real SDK handle. A forwarding Proxy records the SDK boundary; it is not a text/model setter. With caret 14, it makes exactly one public `deleteText(story, 9, 14)` call and returns caret 9. The title becomes `Een mooi `.

Both the original-source arm and the normalized-before arm save successfully. Each returns **exactly** the already-passing native word-output bytes, SHA256 `6995def2651cac0c2dfdfe0f61f96629605bb54339e13c45129dec5a80d572ae`. A new kernel handle reopens each saved package with the expected title. All handles are disposed. There is no Undo/Redo in this replay, matching the failure boundary before native Undo.

This is a real SDK/compatibility replay, not native input or React editor lifecycle acceptance. Selection return is an adapted harness boundary. No layout/font registration or WebKit scheduling is exercised. The Linux-native predicate is not falsely claimed active on this Windows Node host; the exact ASCII boundary is 9 in both old/default and new policies. Untouched core serialization matches native normalization exactly here; the complete application's notes/slide-field/flush wrappers were inspected, not executed. The fixture contains no slide-number field and no notes edit.

## Save queue / lifetime source inspection

`source-analysis.json` records canonical SHA256 and narrow conclusions. The five source files already identified by the operator remain byte-identical between C2 and C3.

1. `OfficeStudio.tsx` reads the tab's registered serializer, rejects overlap through `bezigRef`, then calls `DocumentOpslag.opslaan`.
2. `opslag.ts` has its own active guard, captures document ID/revision, awaits any preparation then the serializer, validates nonempty output, and **only afterwards** calls the write callback. Exceptions return `mislukt`; saved revision is not advanced and the active flag is cleared in `finally`.
3. The Presentation serializer in `editors.tsx` awaits `api.flushPendingInput()`, then `api.save()`, then slide-number postprocessing. The rich-notes facade calls the underlying target's save **before** notes postprocessing; with no modified notes it returns the bytes unchanged.
4. In the pinned SDK React chunk, synchronous save rejects an obsolete handle or outstanding busy/composition state before calling `v.save()`. The legacy synchronous flush uses the SDK's guarded handle operation; it is not evidence that every native renderer state was captured. SDK teardown disposes the owner/handle and clears its current reference. `useTabbladen.ts` removes the tab serializer when the tab closes and rejects registration for an absent tab. Existing checks do not reveal the failing native handle/renderer object's actual history.
5. The SDK core `save()` calls guarded `renderer.saveBytes(document)`, whose generated wrapper invokes `pptxrenderer_saveBytes`. Disposal clears listeners and frees both renderer and document. The observed native toast names this renderer export, not the native file writer.

The PNG was personally viewed: edited title/caret, dirty state and the renderer-save error toast are visible. Together with unchanged disk bytes, this supports the existing **source-based inference** of failure before native write; there is still no direct IPC-entry trace or full native JS/WASM stack. No stale-handle, queue race, font issue, renderer poisoning or C3 regression is established. The exact same before bytes and eleven recorded key-event/focus objects accompany one native PASS and one native FAIL.

## Smallest proposed next boundary, not executed

Request root review before any additional code/runtime. A single separately frozen diagnostic native run should preserve the original input sequence and capture passive serializer boundaries: current tab/document/handle identity, SDK version token and lifecycle generation at save/flush entry and completion, last actual update kind, SDK save entry/error with full stack and whether the write callback was reached. Record existing renderer/font registration identities rather than changing or removing them. Do not insert a delay/retry/reopen workaround or discard edits. Keep the native original file/dirty/error guarantees and byte oracles. If it fails, retain the first failure; if it passes, report non-recurrence, not a fix. No broader retry matrix or app rebuild is allocated by this proposal.

## Replay and cleanup

`node qa/issue403/replay.mjs` uses only the already-existing local dependency checkout and original retained files at explicit sibling paths; it starts one bounded offline child. See `execution.json`, `replay.json`, independent `content-check.json` and the file inventory. It makes no network calls and applies no product edits. All own CLI/child processes ended; no local GUI/server/capture/Computer Use session was started. Original native proof, issue state, C3, main and releases remain untouched.

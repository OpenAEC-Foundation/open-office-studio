# Review of current #403 save/recovery changes

Runtime source **ba7df995831e25f3cce9d7881062e13718dbddc3**, tree **a7c901fc4462c70667e40012f157b606eccea3c0**, version2026.50.1, identical to PR432 head tree. Own test-only commit **03c15accd3f273b589879dffaecbac3c0c4572b6** adds three focused regressions; no product source was changed. Issue403 remains OPEN. Original C3 failure and4December B1 NOT_REPRODUCED remain separate immutable evidence.

## Outcome

No blocking product defect was reproduced in the reviewed recovery delta. PR427 adds a retry bound to the same storage/document identity; PR429 invalidates the application-driven old editor callback and refuses incomplete PPTX output; PR430 ignores stale results and replaces stale save errors on actual success. These are recovery/validation/lifecycle safeguards, not an established fix of the intermittent renderer trap.

The source checks document/revision identity around serialization, keeps dirty state on failure or concurrent edits, and releases the busy guard. The normal PPTX path awaits pending input, retains rich-note postprocessing and validates package/slide parts before writing. Retry re-reads current tab/serializer state and does not reload/discard the draft. Existing rich-notes tests verify unaffected XML parts and relationships; the new failure regression verifies pending notes plus further edits survive a failed underlying save and successful actual-WASM serialization.

## Checks and exact scope

-66 existing focused tests passed:17storage,10notifications,21rich notes,14PPTXoutput/slide checks and4pinned SDK transform/dispatcher cases. Three added tests pass: late serializer/writer error from a replaced document and rich-note draft recovery with further edits. Full TypeScript check passes with empty output. This is69 focused passes across two targeted invocations, not a full-suite or GUI run.
- Fresh own checkout and node_modules, frozen pnpm11.25 lock, offline install298reused/0downloaded/ignore-scripts. Runtime was Windows Node24.22.3. Current PPTX-WASM6302176B/SHA3a4be932 equals the frozen B1 asset. The JS transformer is exact-version-bound and changes snapshot/input behavior; no new serializer WASM was produced. Canonical and WindowsCRLF working hashes are both retained, without pretending they are identical.
- Two first versions of my added notes-reader assertion used the wrong reader API; their failed JSON results and the associated first typecheck error are explicitly retained as test-setup history. Correct Pakket+slide-path reading passes. No product fault is inferred from those author mistakes.
- Official Desktop CI48366380668 has three successful OS jobs on7fa6bc1b with the same runtime tree asba7. This metadata is retained. It is not a causal403 proof. Owner8020 alone audits the existing Linux native artifact; no duplicate download was made here. Advisor retains Windows GUI ownership. No new browser/native/macOS acceptance was performed by this review.

## Concrete QA boundaries

The native batch helper injects a temporary JavaScript API.save exception (lines250–266), not a WASM renderer trap. Its Retry branch calls a DOM button.click (line294), so it proves recovery-handler execution in the native process, not physical pointer/focus activation. A separate recovery arm uses genuine CtrlS key input. Both script branches check unchanged file+dirty state after failure, further edits and exact title readback/new-process reopen; independent raw-run qualification is left to the assigned native owner. The new unit regression similarly labels its controlled error and mocked editor flush; its actual handle serialization/postprocessing uses the real pinned WASM.

The original trigger/state, real trap error/lifetime path, and trigger-specific correction across applicable platforms remain OPEN. The issue's4December24-pass comment is historical author-reported release evidence, not current-pin raw evidence or a deterministic fix. No healthy repeats, speculative retry/delay/reload fix, issue status/assignee/comment, PR/main/tag/release/publication change was made.

Review source points: OfficeStudio447/471/482/490/539; DocumentOpslag80–103; editors179–197 and544–547; dianummers59+; meldingenWinkel64+. Detailed facts and limitations are in review.json.

All own test/typecheck commands have ended. No app, native host, browser GUI, recording, Computer Use or server was started; only inert local dependencies/receipts remain.

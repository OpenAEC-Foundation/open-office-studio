# #403 observer stack-contract correction

This changes only the **unapplied QA observer proposal**. App source remains exact main25. No SDK/WASM initialization, build, native app, browser or download occurred.

Independent review of immutable `43dd96fd49db3ba4b0923786930820c762839b3a` found that a missing/non-string/empty error stack became an empty string while the trace still claimed completeness. The original **CHANGES_REQUIRED** receipt is retained byte-for-byte, SHA256 `a130ebb6d2196c9a977d36150fbebe48df96b20a4d420f30e4663d842850413c`. Its 26 author and nine additional passing checks do not negate that failing negative. Old proposal, issue/native failure, offline proof/setup failures and 26-check receipt remain historical at 43dd.

The observer now reads the stack once. Missing/deleted/empty/non-string/whitespace-only stacks and undefined/null throws at an error stage explicitly stop recording with `lossReason: TRACE_STACK_UNAVAILABLE`, `lost > 0`, `complete: false`. Earlier chronology remains intact. No stack is fabricated, no product error is substituted and no retry is attempted. Capacity loss and observer accessor failure have separate explicit loss reasons. Successful disposal without an error still does not invent an error stack.

**34 pure contracts PASS**, including all prior recorder/transform/syntax/lifecycle cases, seven unavailable-stack negatives and the transformed save's original exception identity/single-call behavior when its stack is unavailable. The new report is `contracts.json`; the old `docs/tests/issue403-observability-20261204/contracts.json` is unchanged. Earlier inventories that include QA source files bind historical 43dd, not this later QA code. This directory's inventory binds the current follow-up.

`git apply --check --cached` passes against canonical main25. The regenerated patch and proposal remain disabled and unapplied. Independent delta review, complete project typecheck, research source/private identity freeze, builder/native adapter/clock review and root allocation remain required before any execution. The separate Linux research recipe is still disabled preparation and is not included in this correction's approval scope.

Replay: `node qa/issue403-observability/contracts.mjs`. It does not initialize the SDK/kernel or an app. All own CLI/checker processes have ended. No own capture/Computer Use/session/server is open; no shared process was touched. #403 cause remains OPEN; this corrects evidence completeness, not the product serializer.

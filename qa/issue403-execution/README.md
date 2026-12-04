# Issue 403: disabled one-host research harness

This executable preparation supersedes the pending design-only recipe at ec47b24b. It is not a product fix and does not establish a cause for issue 403. No frontend, package, SDK initialization, Linux host or native input was executed during this preparation.

## Frozen application

- Base: main `25ab02b9cd386c62b81e61abd2f25c44d403aefe`, tree `5b5cdd84e1b9dce5e52aabbe340ed8aa42c004e0`.
- Derived source: `d267419dbe29a4ac0b045833beac22c86977fa18`, tree `098b9e57c396fd80809cb5f69de697757c3a58c9`.
- This applies only observer 325b9fb0 / patch SHA256 ae48ef9c2fae2b93fb0e1d4c4e7f0aa3bf87823decdff67b6c039d05a59beedf and the private QA403 identity overlay. Ten canonical files differ from the base; application behavior changes are confined to the reviewed observer.
- Full-project `pnpm exec tsc --noEmit` succeeded on the canonical derived checkout with frozen lockfile and own dependencies. Exact receipt: `typecheck.json`, SHA256 e1c25f684de1a66935c863c561a5903aa8b66c882fd9581f4bfd031dc393e1bc; raw output is the retained zero-byte `typecheck-raw.txt`.
- `observer-review.json` is the byte-original independent/root PASS_SOURCE_PURE_PROPOSAL_ONLY receipt (SHA256 cdebfc0999c3287a5e911a2d19c385a9be817ab2d8dcfc6ef36820db2bdf26ba). Historical 43dd and EDF findings remain in the preceding commits.
- The entire transformed pinned SDK module was syntax-checked only (`sdk-syntax.json`); the module and WASM were not executed. This is separate from the full application typecheck.

## Single allocation contract

`request.disabled.json` is deliberately closed: all approvals false; live nonce, timestamps, workflow reference and harness pin are null. Root must review and allocate an exact future harness commit and manifest SHA in one externally hashed input; there is no self-referential request commit. The registered manual-only path is `.github/workflows/office-tab-focus.yml` on this own QA branch. No push trigger, automatic follow-up or production workflow change is introduced.

The first inline gate counts queue/bootstrap/setup against the original request start, before checkout or tool provisioning. One clock allows 75 minutes work, 85 minutes cleanup and 90 minutes upload, further clipped to 15:40 / 15:50 / 15:55 CET on 4 December 2026. Latest start is 14:25 CET. There is no clock reset or continuation request. Source/manifest/request/actor/attempt/ref/typecheck gates fail closed. Every own child command is deadline-bounded; root commands carry the same nonce and an inner timeout. The final cleanup helper runs with root permission and inspects exact nonce plus PID start identity, including root children; it does not match process names or stop another allocation.

Only one Linux Suite DEB is built, with VITE_PPTX_SAVE_TRACE=1 and VITE_STUDIO_VARIANT=office. Hosted Node 22 and Python 3.12 are selected from the actual toolcache and their versions and file hashes retained. Pnpm 11.25.0, frozen dependency lock, Rust stable, tauri-driver 2.1.0, existing source font/dictionary helpers and Ubuntu prerequisites are provisioned within the same clock. A fresh full typecheck must pass again on that host. One package and extracted/installed ELF are hash-bound; research identity and actual frontend entry are checked. No seven-app or other-OS build exists in this lane.

## Exactly two actual UI arms

Both start with a private copy of original fixture SHA256 d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723 and separate seeded profiles. The unchanged source fixture is audited again afterward. W3C pointer/key actions are reused from the source-qualified stock protocol; stock programmatic close, forced-save-error and model/state setter routes are not called. Read-only JS observations and trace export are logged alongside actual protocol requests.

1. Ordinary: title focus, original Home/End + Ctrl-S normalization, actual Ctrl-Backspace + Ctrl-S, normal close, actual child wait exit 0, fresh PID open and visible/XML/disk readback.
2. History: the same sequence, followed by actual Ctrl-Z/save and Ctrl-Y/save, then normal close and fresh PID readback.

Expected before SHA256 3767aafa060420897ee6d2395e7e469ed382699dd4a84ac653f14144c4f971f4 and deleted SHA256 6995def2651cac0c2dfdfe0f61f96629605bb54339e13c45129dec5a80d572ae remain strict. Retained PPTX bytes are independently ZIP/CRC/XML checked for the title change, every other slide-1 shape, relationships and member set. A changed serialization is not silently normalized. Original, before, deleted, history and fresh-reopen bytes, screenshots, W3C logs and raw trace snapshots are retained in the artifact. The original source itself is pinned in the frozen repository; its owned per-arm file copy is retained before any normalization as original.pptx.

Successful save observations require the *actual* positive SDK hook, ready-handle/document/renderer identities, flush/save/write ordering, one unambiguous SDK save per storage interval and zero trace loss. Missing hooks, missing stack, ambiguous lifetime, deadline or cleanup errors remain INCONCLUSIVE/failed. A joined saveBytes unreachable error stops immediately and preserves the full original stack/trace and last disk bytes; no retry or next arm is permitted. Two clean arms mean NOT_REPRODUCED, never a fix or an explanation of the old failure. Trace is exported before normal process quit; no post-disposal JS completeness is claimed. Normal exit is independently backed by the wrapper's actual child wait, not disappearance alone.

## Preparation validation and limits

The earlier 32/e922 Windows-working-byte typecheck is preserved in typecheck-historical-32.json. Its canonical-checkout label was too broad: an existing checkout-index kept CRLF files. The final d267 typecheck instead used a new empty canonical-LF checkout-index and counted and copied 6843 regular files before checking; the Git tree contains 6885 blobs. The42 uncounted entries are historical documentation, explicitly listed in typecheck-input-inventory.json. A subsequent full typecheck enumerates every actual input, independently restores all tracked inputs from Git and SHA-verifies them; none of those42 entries is a TSC input. All ten research source hashes match Git. The unrelated copyright encoding error in the first overlay merge was corrected back to the exact base value. Neither discrepancy changes observer logic.

Pure guards cover closed/wrong/stale authority, unchanged clock, source/typecheck mismatch, positive trace joins and negative hook/owner/loss/lifetime/stack cases, exact nonce ownership, genuine fixture XML and a mutated other-shape rejection. YAML is parsed using the already installed parser. These checks do not prove Linux process-group behavior, sudo/package cleanup, host readiness, pointer focus, GTK close/wait, build or native serialization; those remain runtime gates for root's separately reviewed allocation.

The earlier offline evidence 4628a9ceb308c0865b052fdc7094076170854e92, including two setup failures and its NOT_REPRODUCED result, is unchanged. Current-tree native CI reuse is historical evidence only and supplied no raw PPTX outputs for independent XML auditing. No main, tag, release, issue status or priority was changed. No local GUI, capture, browser server or native process was started by this preparation.

## Review correction after455

The original four accepted-negative reproductions remain byte-original in docs/tests/issue403-execution-20261204/review-455. The new oracle requires earlier unique ready, exactly nested flush-enter/exit and editor-save-enter/exit on one facade API, one native SDK invocation, stable document/renderer IDs and no disposal before or during save. Facade API/handle proxies are explicitly reported separately from native API/handle. Their relationship is derived from the unique nested invocation and hash-qualified notitiesSessie facade source, never inferred from equal object IDs. Native/storage statuses must be opgeslagen; shell.save.exit is afgerond according to actual OfficeStudio source. Foreign/overlapping spans and missing hooks remain failures. No application source or observer changes were needed for this correction.

Typecheck receipt e1c25f additionally binds the canonical package/lock/config hashes and the actual1817-file typecheck input inventory (1296 tracked canonical inputs plus dependency declarations). Earlier5c6a retained the old CRLF installation hashes in its package/lock fields; those are now historical only, and the Linux controller requires canonical source hashes without normalization. The complete raw full-typecheck input list and the42 uncounted documentation paths are retained. The successful typecheck is distinct from an initially overlong Windows argument list during its subsequent index-cleanup step; that cleanup was repeated in bounded batches and both worktrees are clean.

## Final error-lifetime closure

The original bed34 CHANGES_REQUIRED receipt and accepted document/renderer mutations remain byte-original in docs/tests/issue403-execution-20261204/review-bed34. qualified_error now reconstructs each earlier completed invocation of the same SDK handle and requires the native API/handle, facade API/handle and document/renderer relation to match the failed invocation. An incomplete earlier call or inconsistent identity is INCONCLUSIVE. The original qualified stable-lifetime trap stays positive; either last-call document-only or renderer-only mutation is now negative. Application source, observer, controller and clock are unchanged.

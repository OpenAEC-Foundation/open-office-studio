# DPI restoration diagnostics — proposal only

No runtime edit, probe, host, input or retry is authorized by this document. The canonical FAIL47315891177/proof76f8ba06 and prior FAILs remain intact. Source target remains published49.6/460c, not current main or testbuild49.7.

## Established boundary

The recorded five native phases qualified; actual text/path/selection/style/focus/physical Save-hit and two click events are retained. The saved DOCX independently has exactly A's marker/single paragraph/inline controls, while the external source artifact is B. These bounded subsets do not pass the unexecuted caller save-terminal/stat-read, edit/directsave, normalquit or fresh-PID reopen.

The helper's try body recorded no error. Its finally comparison produced `dpiRestored=false`. During the five earlier observations the context value was34 and the API comparison with requested PMA_V2 returned true. The raw initial context, setter return, current context after restore, last error, validity and native thread IDs were not recorded. Therefore actual restore failure versus observer/interop/thread-context interpretation remains **OPEN**.

The code **already calls AreDpiAwarenessContextsEqual**. A proposed correction from raw pointer equality to API equality would not address the demonstrated source. Microsoft says context handles contain informational flags and require the API comparison; it is not valid to infer equality from numeric handles or a coarse awareness enum. [AreDpiAwarenessContextsEqual](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-aredpiawarenesscontextsequal), [GetAwarenessFromDpiAwarenessContext](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getawarenessfromdpiawarenesscontext).

## Smallest proposed source delta, after review

Instrument the **same existing** initial SetThreadDpiAwarenessContext(PMA_V2) and final SetThreadDpiAwarenessContext(originalOldReturn). Do not add a different context, another restore attempt, a global setter, a new thread, a scheduler/apartment change, UIA access to another window or a pause. Preserve the original IntPtr for restoration without string/number serialization or masking.

Capture one compact record around each setter on the same calling native thread:

| Stage | Required new observations |
| --- | --- |
| Before initial set | Native GetCurrentThreadId, managed thread/apartment/runtime details, current opaque context, requested PMA_V2 token, validity/awareness for each. |
| Initial setter | Exactly one existing call; opaque previous-context return; immediate native error/cached Win32-error capture; native thread ID before/after; current context after set. |
| Initial checks | IsValid on returned/current tokens; AreContextsEqual(before, returnedOld) and AreContextsEqual(after, requested); record raw signed64+hex values for diagnosis only. |
| Before restore | Native thread ID and current context again, original old-return token unchanged, validity and awareness; compare native thread identity to initial setter. |
| Restore setter | Exactly one existing restore call; return value (the context replaced), immediate errors, native thread ID before/after, current context after restoration. |
| Existing final guard | Returned token validity, current/old validity and AreContextsEqual(after, originalOld). Keep the original strict restoration requirement. Coarse enum equality cannot replace it. |

[SetThreadDpiAwarenessContext](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setthreaddpiawarenesscontext) returns the prior context; [IsValidDpiAwarenessContext](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-isvaliddpiawarenesscontext) distinguishes unsupported/null tokens. [GetCurrentThreadId](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getcurrentthreadid) identifies the calling native thread. Captured context tokens and thread IDs are evidence, not a basis for a guessed repair.

Proposed interop instrumentation should set DllImport SetLastError=true and read the cached error immediately after each setter before unrelated API calls. The actual WindowsPowerShell/.NET Framework host matters: error values can persist there, so clear the *own helper thread's* last error before the measured call and record that reset explicitly. Capture raw/cached results without conflating them. A tiny managed wrapper may bundle the before/call/error/after reads in a single call, still performing the same setter only once on the same caller thread; do not move the work to another thread. [Interop error-capture contract](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.dllimportattribute.setlasterror).

Persist entry/return/cleanup observations even if a check fails. Preserve the first try-body exception independently of all cleanup errors. If body fails and restore also fails, retain both and keep the original body error primary. If only restore fails, that cleanup error is primary. An unknown/missing record, invalid return, thread change or false equivalence remains FAIL/INCONCLUSIVE. No retry, global context reset or ignored guard.

## Optional no-input preflight on a future explicitly allocated host

Before any installer download, use an isolated **powershell.exe** helper matching the actual helper's x64/.NET/runspace/apartment and assembly-load order. Record those facts. Run only the same owned-thread set/query/restore pair with the above diagnostics and no UIA tree query, app launch, file dialog, keyboard, mouse, capture or store/security operation. This would consume at most5seconds from existing preparation reserve, without extending job/interaction/cleanup budgets. It is not being run now.

A failed or ambiguous preflight stops before package download and preserves its small receipt. A passing preflight proves only the no-body baseline: it cannot certify restoration after real UIA/message pumping/input. If the parent separately authorizes a full attempt, the same instrumentation and unchanged final restore guard must remain in the real helper as well. A new review/frozen source/request/nonce and explicit allocation are required; old consumed allocations cannot be reopened.

## Minimum pure checks for the future diagnostic delta

Use clearly synthetic native-result models to reject missing records, invalid/null old tokens, initial/restore setter failure, native thread mismatch, non-PMA after-set context, invalid after-restore context, false API equivalence despite equal coarse enums, and lost primary errors. A pair with different raw handle flags but true API equivalence must not fail merely on raw numeric inequality. Replay current473158 as insufficient to diagnose restore, never as restored. No pure model is an actual Windows DPI/cleanup PASS.

No changes to package/signature/DER, source/snapshot/oracles, control graph, path readback, physical hit, Save, lifecycle or cleanup requirements are proposed. No main/publication change.

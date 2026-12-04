# DPI diagnostics: source implementation awaiting independent review

This is the bounded implementation following proposal7258728e. It authorizes no native probe, installer download, host, app input, retry, main change or publication. The existing request remains closed; `runDpiBaselinePreflight` is absent and therefore off. Published49.6/source460c and every package/signature/payload/focus/save/XML/lifecycle budget remain unchanged. The earlier proposal and retained FAILs are historical and have not been edited.

## The actual helper

`dpi-scope.ps1` declares one small managed wrapper. Each of the two existing functional setters is still called once on its original calling thread: initial PMA_V2, then restoration using the actual original returned `IntPtr`. There is no global setter, task/thread migration, masking/serialization of the functional pointer, extra setter or retry. A wrong restore thread is recorded and refused before the write; it remains failure.

Each wrapper records native thread entry/before/after/exit, before/requested/returned/after opaque signed64+hex tokens, validity, coarse awareness, API-equivalence, the observed own-thread error clear and immediately captured cached/native last-error after the setter. `SetLastError=true` supports the real WindowsPowerShell/.NET Framework cache. Raw token numbers and coarse awareness never establish equality; `AreDpiAwarenessContextsEqual` remains mandatory. Nonzero post-call last-error is diagnostic, not independently treated as a failed successful setter.

The original outside restoration `AreDpiAwarenessContextsEqual(GetThreadDpiAwarenessContext(), originalOld)` check remains. Body input and its readiness fences are unchanged. The first body error and separate input-release/restoration/proof-write errors are retained; cleanup does not replace the first body error. A sole cleanup failure still fails the helper. Full-case observations include an additional read-only native-thread/current-context record; no capabilities or acceptance criteria were weakened.

## Optional no-input entry, not executed

`dpi-preflight.ps1` can only run on a separately allocated own hosted Windows machine with a matching nonce. The consumer requires an explicit boolean `runDpiBaselinePreflight:true` and Win32 lane; absent/false leaves it off. Its existing preparation reserve supplies one absolute maximum five seconds, including process startup and declarations. The consumer calls the same x64 `powershell.exe -NoProfile -NonInteractive`, requires Desktop/.NET Framework, and records executable/CLR/apartment/runspace. It loads the same UIA/Forms assemblies and native declarations in the same order, but invokes no UIA tree/window/input/capture method. Only the same managed set/query/restore pair executes. No app is launched, no installer is downloaded and no security/store/global DPI setting is touched by this entry.

The entry preserves partial/error observations. A failed, missing or timed-out report stops the consumer before installer download. Deadline expiry never suppresses a necessary restoration attempt, while the parent process timeout caps the probe at the same deadline. A successful entry means `PASS_DPI_BASELINE_ONLY`: restoration after real UIA/message pumping/input is still unproven. The full helper instrumentation and original guard remain mandatory in any separately approved later full attempt. No host allocation or request has been activated by this change.

## Directed checks and limitations

The new pure policy has six positive models and29 negative models, including different opaque flags/API-equivalent tokens, same coarse enum/API-unequal tokens, failed/missing setters, wrong/missing native threads, incomplete errors/tokens, and first-body versus multiple-cleanup error ordering. These are models, not Windows DPI results. The exact original473158 native audit is replayed as **RESTORE_UNKNOWN_FAIL**, with its false restore assertion and missing transition/thread observations intact.

Three C# declaration blocks compile under actual x64 WindowsPowerShell5.1/.NET Framework without invoking any declared native function. Seven PS files parse. The21 Node contracts,21 old UIA checks,38 Win32 negatives/four synthetic readiness models and all28 actual earlier missing-observation audits pass their directed expectations. The original attempt is not rewritten: canonical run473158 remains FAIL; saved-A/readiness PASS subsets do not establish caller save-terminal/direct-save/normalquit/newPID completion.

Raw receipts and canonical source hashes are in `docs/tests/windows-saveas496-20261204/dpi-diagnostic-implementation/`. Actual PInvoke, no-input timing, thread/DPI restoration, full native SaveAs and lifecycle checks remain **NOT RUN** pending independent review and a separate allocator decision.

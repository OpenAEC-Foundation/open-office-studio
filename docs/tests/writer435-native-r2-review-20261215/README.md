# Independent #435 R2 source review

**QA_R2_SOURCE_REVIEW_PASS_WITH_RUNTIME_NOTRUN** on final `d90ec8dc234f45eecec41c8695bcef1f9d7aa449`, including preceding `12d7affd`.

The eight changed QA paths were read independently. The 36 targeted Node checks passed, including negative native-focus cases and actual local-helper refusal before desktop APIs. The actual C# source was compiled and its pure fixed-batch, layout and partial-release builders tested without invoking any Win32 desktop function. Final d90e changes only README/main: an explicitly visible GUI launch and runtime/launch logging. The pure-tested files are byte-identical to 12d7; final main syntax and the whole delta's diff check pass. The full QA/helper/workflow byte witness is in `review-d90e.json`.

The native helper is restricted to the exact disposable hosted allocation and owned process/path/birth/window. Prefix plus CtrlV is a fixed single software-input batch. Partial counts stop; there is no replay or reset of unrelated keys. Source/package/deadline/oracle/save/history/normal-quit/new-PID requirements remain. Successful OS insertion is insufficient: the real trusted paste, MIME, actual target and original saved DOCX must still qualify. See the [SendInput contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput).

The final visible-launch change is consistent with the [libuv source](https://github.com/libuv/libuv/blob/v1.51.0/src/win/process.c#L981). The actual runner versions and live visibility/focus observations remain necessary. This does not establish R1's cause. Pre/post focus snapshots are not an observation of every instant; partial cleanup success and complete lifecycle require actual run receipts. This is software-generated input, not physical HID coverage.

R1 remains the original real FAIL with prefix-only DOCX and forced main-process cleanup; its independent evidence is on `ba207748`. This review grants no host allocation and claims no native PASS. No reviewer GUI/clipboard/capture, desktop API call, application build, installer download, driver edit, issue or main write occurred. Only the coordinator may allocate a fresh run.

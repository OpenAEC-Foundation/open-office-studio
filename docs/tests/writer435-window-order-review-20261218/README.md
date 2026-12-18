# Independent #435 owned-window-order source review

**QA_OWN_WINDOW_ORDER_SOURCE_REVIEW_PASS_RUNTIME_NOTRUN** on `c5c2319ec4d2d0de5739255f58724da19afca59c` versus 0ecf. Four QA files changed. All 73 targeted Node checks and the actual C# pure selector/ABI/point-validation checks passed independently, without a desktop API call. The scoped diff check passed. The full 27-file QA/helper/workflow witness is in `review-c5c2.json`.

The verified own document root receives one HWND_TOP request with flags `0x213`: NOSIZE, NOMOVE, NOACTIVATE and NOOWNERZORDER. There is no foreign insert-after handle or HWND_TOPMOST. Own identity is rechecked afterward; the existing physical hit, mapping, cursor, input-state and postfocus/body gates still follow. The fixed keyboard/paste/first-DOCX/oracle/history/lifecycle/deadline/package criteria remain unchanged.

The flags agree with [Microsoft SetWindowPos documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos). Microsoft's [HWND_TOP explanation](https://devblogs.microsoft.com/oldnewthing/20051121-10/?p=33263/) distinguishes this operation from changing a window to topmost. This is not a recorded native-window-style inspection, and the API's desktop/session/foreground-permission restrictions remain. The request is not a guaranteed remedy for the previous wrong-root hit. Actual successful physical target and foreground/body focus are still required.

Ordering failure records GetLastWin32Error and stops. A zero orderError after success is an unfilled default, not an actual GetLastError observation. Previous click partial-release and snapshot/scaling limitations remain. The exact earlier failed proof is retained on `49d2d339`.

No reviewer local GUI/clipboard/capture, SetWindowPos/Click/desktop API, host/dispatch, app build, package download, driver edit, issue or main write occurred. Only the coordinator may allocate native execution; no native PASS follows from this source review.

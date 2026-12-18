# Independent #435 UIA source review — 18 December

**QA_UIA_FOCUS_SOURCE_REVIEW_PASS_RUNTIME_NOTRUN** on `d2a95893c3e08c728ada32fcda0e6120d6312c91`, scoped against reviewed `846e7f10` to `qa/writer435-native-windows` and the manual workflow. The QA-only branch starts from main `75cf4eaf`; application acceptance remains the historical unsigned C2 2026.50.1 package at `55944b64`.

All 62 targeted Node checks passed independently, including local helper refusal before desktop APIs and negative focus-transition checks. The real C# source compiled and its pure selector/ABI/fixed-input/partial-release/provider-identity tests passed without calling desktop APIs. JS main/entry syntax, PowerShell parsing, YAML manual-date/clock wiring and the scoped diff check passed. The full 27-file QA/helper/workflow byte witness is in `review-d2a9.json`.

The dedicated MTA helper makes at most one UIA focus request on the exact qualified document HWND. UIA provider PID/handle, own process path/birth and root identity are checked. Returning from SetFocus is insufficient: live foreground, focused root and the main consumer's document/body focus remain required. Exceptions retain HRESULT; helper execution is limited to the lesser of 15 seconds and the remaining work budget. Missing receipts or denied/incorrect post-state fail. No input replay or foreground-policy bypass was added.

The original canonical batch, untouched first DOCX, strict MIME/target/25-character/style oracle, history, normal quit and new-PID reopen requirements remain. Earlier actual failures are retained. The source change has not proved that the R3 foreground denial is solved.

Runtime limits remain: UIAutomationClient loading/provider behavior and actual focus effects need hosted execution. A timed-out helper can leave a missing receipt; it cannot be reported as a successful focus action. Cleanup receipts cover owned processes, not a global COM/process inventory or temporary-install deletion. Only integration can allocate a fresh native run.

No reviewer local GUI/clipboard/capture, desktop API call, application build, installer download, host/dispatch, author-branch edit, main or issue write occurred. Only the pure builder tests and the helper's explicit local-refusal path executed locally.

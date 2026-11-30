# Database locator qualification and C2 diagnostic QA proposal

This is QA-only preparation, targeting application C2
`fe4796f778524115e3769fcb88059b0588684d52`, tree
`51d9867740b7cafc461dd9729d336f4c52001d9b`, version 2026.48.2, Database route `/`.
No C2 Database build or application browser run has started. Request templates
remain disabled with null Q/worktree/output/clock. A fresh clean C2 workspace
with absent default Database output is needed; the C1 output remains read-only
reference, not evidence for C2. Original C1 FAIL/build PASS 16d53f64 is unchanged.

## Read-only source and actual small library qualification

Feedback, shared Modal/dialog-stack, Database entry and workspace keyhandler are
byte-identical C1 to C2. DB global keys are Ctrl/Meta+O; workspace keys skip dialog
targets. Modal/stack Escape/Tab logic does not show a CtrlBackspace close route.
There is no original DOM record proving disappearance, hiding, disabled state or
ambiguous labeling after that app witness's cancel/reopen/title edit.

The explicitly allocated tiny about:blank test uses the EXACT C2 Description JSX
in a standalone real React19.3.1 controlled textarea, Playwright1.62.1, no Office/
Database components, server or network/POST. It creates a draft, really unmounts
and remounts the field while retaining state. Original exact-label count is 1 when
empty, then 0 after remount, although DOM contains one visible textarea with the
exact retained value. Raw outerHTML, textContent, labels, value and locator counts
are preserved. The installed Playwright selector recursively reads label text,
including a remounted textarea child textnode. Eight actual cases pass, including
six negative variants: wrong label, duplicate, hidden, disabled, readonly and
wrong type. This proves a library/DOM false-negative mechanism, not the missing
historical app DOM or a new product bug. No issue or application fix is claimed.

## Fixed selector and diagnostics delta

Every actual Description operation now uses ONE fixed source-bound selector:
`form.office-feedback-form > label:has(> textarea) > textarea`. It must be unique,
directly labeled Description, TEXTAREA/rows5/maxLength5000, visible, enabled and
not readonly. No alternative locator fallback or weakened application criterion.
Exact value assertions after filling remain mandatory.

Before/after title word deletion and Description fill, plus initial/draft/cancel/
reopen checkpoints, retain named dialog counts, original exact-label counts,
fixed-selector counts, synthetic outerHTML/field types/labels/editability/value,
active element and observed key/focus/input events. Observer only records; no
document/form setters, preventDefault or product handler edits. Instrumentation
can affect timing, so a future non-recurrence alone does not prove old causality.
On any FAIL, checkpoint/full DOM and bounded PNG capture occur BEFORE browser/
server cleanup, under the existing independent external hard supervisor.

Fourteen pure Node controls and eleven parser checks PASS. They include failure
capture continuing after checkpoint error, unavailable closed-page and rejected
non-synthetic capture. Those capture tests use explicitly MOCK image bytes, not
real failure screenshots. Existing four external supervisor checks are reused
from byte-identical e0fad68e code and root review. The tiny real browser closed
normally; its own browser/driver/supervisor PIDs were independently absent.

No new Database/frontend application build, application browser test, six Office
repetition, native test, live backend/storage acceptance or main/tag/release write.
Root must review this exact QA pin before any separate C2 app allocation.

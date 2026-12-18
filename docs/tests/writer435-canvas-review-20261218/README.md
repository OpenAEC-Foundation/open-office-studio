# Independent #435 canvas-activation source review

**QA_CANVAS_ACTIVATION_SOURCE_REVIEW_PASS_RUNTIME_NOTRUN** on `0ecf4ea6f99dd746d003a39711dfe88da81c5897`, scoped to seven QA paths above d2a9. All 69 targeted Node checks passed independently, as did the actual C# pure selector/ABI/point-validation tests, main JS syntax and scoped diff check. The 27-file QA/helper/workflow byte witness is in `review-0ecf.json`.

The initial activation point is derived from the existing editor canvas and checked against the DOM editor area at DPR1. Native validation requires DPI96, client/viewport dimension equality, an in-bounds point, standard mouse buttons and matching own-root physical hits before and after cursor positioning. Mapping, cursor and pressed-input state are checked again before the down/up pair. Only initial preparation may activate; a later foreground loss fails. Actual own-window foreground and document/body focus remain required afterward.

A partial down gets at most its matching up; it is still a failure without replay. Failed cleanup insertion is not a cleanup PASS. The keyboard batch/release implementation, saved-data/canonical/history/lifecycle tail and format-oracle tail were independently confirmed byte-identical to d2a9. No action was inserted between canonical prefix and paste. Existing package, helper deadline, supervisor and cleanup criteria remain.

This is source/pure approval only. DPR/DPI/client equality deliberately restricts the route; it is not arbitrary scaling support. The DOM point and physical-root snapshots do not continuously observe DOM layout at mouse-down, so actual postfocus/body and saved data remain necessary. Software-generated activation is not physical mouse coverage. Only the coordinator may allocate a fresh isolated host.

The actual prior UIA failure remains preserved in `6f89f6cd`. No reviewer Click/Win32 desktop call, GUI, clipboard, capture, app build, package download, driver edit, host/dispatch, issue or main write occurred. Only pure builders and the explicit local-refusal path executed locally.

# C3 integration intake, 30 November 2026

C2 fe4796f778524115e3769fcb88059b0588684d52 remains frozen. The canonical integration branch was first fast-forwarded to C2. This next candidate adds the two source-identical Linux corrections for #398 and #399, with regression tests and their sealed original field references. Main, version, runtime pins and releases are unchanged.

The independent local combined check passed 3944 tests, TypeScript, engine save/reopen, version and i18n checks; 10 tests were skipped (listed in local-checks.json). Native Windows/Linux/macOS and the supported production browser route for C3 remain pending. Source and test evidence are in source-intake.json and local/.

Evidence-only intake is listed byte-for-byte in evidence-intake.json. Those files retain their original app pins, including failed runs, skipped cases and bounded passes. Test drivers, active workflows, Mac observer experiments and private #381 runtime binaries were not activated by this intake.

C2 Windows: Writer/Presentation word-delete and history/save/reopen subsets passed; #401 passed separately. One-character Presentation edit/Undo/Redo and three normal process lifetimes also passed. The #27 snapshot A appeared after the external source was changed to B, but first-save native dialog detection was unqualified; remaining template/native chord cases were not reached.

C2 Linux: 22/27 matrix cases passed, four qualified punctuation/emoji differences motivated the two corrections here. The table case still lacks qualified caret evidence. #397 invalid/cancel/no-request UI scope passed. The complete original FAIL remains preserved.

C2 production browser: five standalone feedback shells and Database passed their bounded local-mock UI checks, with no live feedback POST. The #380 optimized Suite/print audit passed independently; joint run 46416788828 remains failed at the later #27 Presentation Undo/notes step. No overall joint acceptance is claimed.

Mac C2: original research pass is separate from this candidate. Candidate native input remains unproven; an exact CI bundle has a failed unsealed signature and may only enter the separately disclosed as-is functional lane. The Darwin reader correction and its current bounded run are QA-only. No resigning, security modification or product save fix is claimed.

Open research stays separate: #381 official runtime/component integration, #375 retained-host build, #366 original user fixture, and broader #27 acceptance. Their owners and immutable handoffs remain the sources of truth.

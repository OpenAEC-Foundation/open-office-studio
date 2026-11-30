# Pending Windows #388 native acceptance

This is a prepared QA case, not an executed test or package acceptance. Integration has been asked to select and freeze the newest suitable Windows build and assign its immutable source/job/attempt/archive/installer/PE binding. There is deliberately no executable candidate manifest or dispatch workflow yet. No P5 installer may stand in for a fixed candidate.

The independent plan has one manual-break match in table row 2 column 1, a separate existing tab, a two-paragraph control cell, ASCII controls and an unrelated bold cell. Single Replace and Replace All must replace `hard^lline` with `hard^tline`, support real document Undo/Redo while the pane remains open, and persist the exact control structure through normal full exit and a different-process reopen.

The generic real-input/save/reopen framework is copied from immutable b4517f797aa207709f844282e2f578b272149d84 with one explicit case-name addition. It is QA-only; no product source is changed. Package/source/signature gates will be bound to the integration-approved producer before dispatch. Syntax checks passed; actual native result remains OPEN.

## First actual run: blocked before replacement

[46383040594](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46383040594), QA e3f4b1d2510ff89b814526426a200397cc8961e0, job141726473848/attempt1, is **FAIL**. Package/source/full-ZIP/NSIS/installed-PE/version/unsigned gates passed. The first prefix edit/save and normal exit/reopen passed, but the next Ctrl+S opened the HTML Save as dialog. The original DOCX still contains the saved prefix; #388 replacement cases were never reached. This is not evidence of a #388 regression. PID6260 exited0; PID7536 needed forced SIGTERM cleanup.

`initial-review.json` records the exact boundary, reuse limits and proposed observation-only diagnosis. `initial-evidence/` retains the original full proof ZIP, raw report, screenshot, actual DOCX, package receipt and policy/extraction logs. No automatic retry was started.

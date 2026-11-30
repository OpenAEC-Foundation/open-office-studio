# Windows Writer #388 native acceptance: blocked before replacement

Application: 55f303a170221ff518917cf0129149d9de842b42, tree229acc7e2df25daa42396ffc53ed12774b18b4b9, version2026.48.2. Integration approved existing Desktop46356709477/a1/Windows141642403061 and its Office-only artifact15350071471. This is explicitly an unsigned development build, not public release acceptance.

[Native run46383040594](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46383040594), QA e3f4b1d2510ff89b814526426a200397cc8961e0, job141726473848/attempt1, is **FAIL**. Source/fix-ancestry/job/full-ZIP/NSIS/installed-PE/version/unsigned gates passed. The first real prefix edit/save and normal exit/reopen passed, but the next Ctrl+S opened the HTML Save as dialog. The original DOCX still contains the saved prefix; #388 replacement cases were never reached. This is not evidence of a #388 regression. PID6260 exited0; PID7536 needed forced SIGTERM cleanup. Policy restoration and uninstaller exit were recorded; a separate residual installation file inventory was not performed.

`initial-review.json` records the exact boundary and limits. `initial-evidence/` retains the original full proof ZIP, raw report, screenshot, actual DOCX, package receipt and policy state. The extraction log also remains inside the original proof ZIP. All results remain separate from the earlier five engine regression passes.

The independent pending functional plan has one manual-break match in table row2/column1, an existing tab, a two-paragraph control cell, ASCII controls and an unrelated bold cell. Single Replace and Replace All must replace `hard^lline` with `hard^tline`, support real document Undo/Redo while the pane stays open, and retain exact DOCX controls through normal exit and new-PID reopen. These functional cases remain NOT RUN.

After the failure, only a small unexecuted observation patch was prepared: actual process command line/CDP process ancestry, passive native IPC receipts with a visibility control, and exact failed-save disk/UI evidence. It does not intercept or replace IPC, set editor state, auto-complete Save as, or weaken the direct Ctrl+S acceptance criterion. The original manifest/package gates remain fixed. No automatic retry or new app build is authorized by this patch. Integration must explicitly allocate any next run.

No product source, main, tag, release or published assets were changed. No local user-PC GUI or recording session was opened.

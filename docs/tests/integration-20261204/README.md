# Office integration handoff — 4 December 2026

Latest user stop: **15:25 Europe/Amsterdam**, wind down15:10 and evidence/cleanup15:20. The bounded test executions are finished. Nothing resumes automatically. The other computer remains release owner; no release, tag or publication was performed here.

This documentation-only intake is based on product commit `43d5ed059a37ee813d514f3a16bd9b4a37d3342e`, whose tree equals main `c680282f1eed89f796806953427564d833cd0942`. It changes no application, dependency, workflow or fixture bytes. Frozen package/producer/test pins remain unchanged. The ordinary49.7 CI source4b960 differs from that product tree only in AGENTS.md; these new handoff documents do not require a rebuilt application.

## Accepted evidence

- Ordinary49.7 local Windows practice: bounded Writer deletion/UndoRedo/save/reopen, exact eightfold copy, Spreadsheet formula/cache42 and Presentation Outline edit/history/save/reopen. The copy showed a temporary layout/count delay; original366 fixture is absent.
- Current-source Chromium browser evidence reused and independently audited on Windows/Linux/macOS, including `/` and `/office/`. Build success and browser evidence do not imply all native acceptance.
- Released49.6 Linux380: complete bounded chord/selection/edit/UndoRedo/save/normal owned exit/newPID reopen, five XLSX states and two original PNGs independently audited PASS.
- Research403 Linux: two actual native arms, six complete save chains, exact PPTX Undo/Redo/reopen and four normal exit lifetimes PASS. Verdict **NOT_REPRODUCED**, on instrumentedB1; no causal product fix or ordinary-main acceptance is inferred.

## Still open

Windows release49.6 default-template automation stops at the mandatory five-second no-input baseline before installation. Mac release49.6 passed ordinary Backspace and one exact saved DOCX, then OCR blocked history; full Writer word/history/lifecycle and Presentation/Spreadsheet acceptance remain incomplete. Issue403 cause remains open. Separate private QA/observer code and historical381/375 research have not been merged into the product.

Prior397/398/399/default-template27/380/401 product changes and laterPR423 are already in the main ancestry; PR422 policy documentation was merged by the other contributor. This intake adds only this handoff. No new product-main merge is justified by these QA-only changes.

## Exact evidence and cleanup

[handoff.json](handoff.json) records per-source PASS/FAIL/NOTRUN, installer identity and cleanup limits. [Full immutable evidence](https://github.com/OpenAEC-Foundation/open-office-studio/tree/bf9891a2c5cddf859faa0e666f117978afc80a2c/docs/tests/integration-20261204) is retained on `codex/integration-proof-c1-20261130-9635` at `bf9891a2c5cddf859faa0e666f117978afc80a2c`, including all original failures and independent receipts.

The verified ordinary Windows installer remains local at `.local/testbuild-2026.49.7-c680282f-20261204/`, SHA4ee56793eeae4ded98c1e5febca6e2a407f81ddc40fb8c6872398a2c71c4a4fa, actually NotSigned. The user's existing app after the separate Feedback test was intentionally preserved; own input runtime reset was confirmed, recording-indicator disappearance was not independently verified. Remote normal-exit successes and forced Mac cleanup are distinguished in the receipts.

# Windows native bookmark #401 — PASS on C2

Application `fe4796f778524115e3769fcb88059b0588684d52`, tree
`51d9867740b7cafc461dd9729d336f4c52001d9b`, version **2026.48.2**.
This is the installed **unsigned Desktop CI Suite**, not signed-release acceptance.

- Producer: Desktop [46400351205](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46400351205), Windows job 141784912417, attempt1 SUCCESS.
- Native execution: [46406590323](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46406590323), job141806429994, attempt1 SUCCESS.
- QA code `ed666a5b7a5e303c7a82276b3f5ec6bf909ec439`; independent review receipt SHA256 `8ff329c7a8bfbb01d0ba01242fcb103cc86953d72528b0b2f59a77272b2fc185`.
- Manifest-only execution child `226f024996f3e8704dce2f0e6d28d2b8162aea1e`.
- Proof artifact15373735342, 569403B, SHA256 `6bd3406f648b5b49de34fc33169629a949585211c3da03da700f6e07f57347f2`, GitHub expiry2027-02-28T11:09:03Z. Its complete original ZIP is retained here as `official-proof.zip` for independent later auditing.

## Actual outcome

All three offered body routes (single-click/Escape, double-click, number) and the
table-cell control passed through real WebView2 pointer/keyboard input. In each
case the marker was saved at **visible offset5**, with exact Undo/Redo and direct
Ctrl+S persistence. The original failure inserted at visible4. The original
fixture b738 was reused unchanged.

The live before-target edit moved the bookmark5→6. The app saved, exited normally
and reopened the same closed-producer bytes in a new process. Numbered bookmark
navigation then inserted `R` at the saved offset6, producing
`BZODY Rtarget tail`; Undo/resave restored `BZODY target tail`. The three owned
process lifetimes were **1856 → 4728 → 9132**, each exit0, with independently
observed CIM creation time and CDP ownership. No forced app cleanup occurred.

An additional offline audit using Python stdlib ZIP/XML (not the JavaScript
runtime oracle) checked all **six original DOCX members**. Exact body/cell text,
all five bookmark IDs/names/stories/ranges, the original table/three rows/nine
cells/bold control and absence of inline controls passed. Original body, cell
and fresh-process PNGs were visually inspected. Double-click and numbered body
PNGs are byte-identical (SHA256 `e2224a5e8a32265ba81bb243a19fc1ead5682fddd1a50189e6fa880baf59383b`);
the former was inspected directly. No screenshots were edited.

## Binding and cleanup

Office artifact15372715128, 385193355B, full ZIP SHA256
`ae16301434484629f756efacf0b1d954fa2a9a01a1b494878497375be1b1b2f3`.
Its sole NSIS member is `nsis/Open Office Studio_2026.48.2_x64-setup.exe`,
385092187B, SHA256 `1894f0376f46a18fa1087206772ebbcc5c7ff92c02d151002eba483d053bfb00`.
Original package-report SHA256 `3bdb7f9f8a76c081398d5c66ea7fc50ca22d21ac9aca6161389b82d136683659`.
Independently extracted payload PE equals the installed PE:
`ee0d6d1ec44d90566697e6fa33659d7f38f79490e9beaebf36b69100e0c52585`.
Actual installer, payload, app and uninstaller signatures were all NotSigned,
with no signer/timestamp certificate. App identifier and version were verified.

`report.json` is the original raw report, SHA256
`2903e2431b33dd59e2b7a3bfef959c18ade2abbd50857b4a30a25a219c5e3f4e`.
`independent-audit.json` records the second parser's checks. `run.json`, `job.json`,
`artifact.json` and `archive-verification.json` bind the successful execution,
selected attempt, whole proof bytes and fresh authorization time window.

The owned apps closed normally, scoped WebView2 policy was restored, and the
private uninstaller exited. Cleanup completed within its separate60s budget.
No independent remaining-install-file inventory is claimed. No user PC,
Computer Use client or desktop recording session was opened. The local metadata
commands and offline audits have ended; no local watcher/server is running.

Limits: bounded #401 Windows acceptance, not whole-Writer or signed-release
acceptance. No new Linux/macOS native bookmark pass is claimed. Original P5
failure, earlier browser proof and C1 evidence retain their separate pins.
No retry, app build, main/tag/release write or new product issue was needed.

For audit replay, safely extract the retained original ZIP into an `extracted/`
subdirectory of a private proof directory and run `python audit.py PROOF_DIRECTORY`.
The script reads the embedded frozen manifest, not a future working-branch manifest.

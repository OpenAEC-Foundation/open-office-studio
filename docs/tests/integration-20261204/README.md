# Office integration resumption — 4 December 2026

The user resumed work today with a hard stop at 16:00 Europe/Amsterdam. Wind down at 15:40 and preserve evidence/clean up at 15:50. At initial resumption no main merge was authorized; the later bounded conditional main instruction is recorded below. No tag, release, publication or automatic resumption is authorized.

## Current source, not the historical C3 baseline

Canonical `codex/integratie-2026-11-16` was safely advanced from the remotely existing `11d1319e` to `8affd5aae2a19bcb4e584bc20c97ed8f28e5c331` by merging current upstream main into integration. No main ref was changed and no history was rewritten. Its complete tree `5b5cdd84e1b9dce5e52aabbe340ed8aa42c004e0` is exactly equal to main `25ab02b9cd386c62b81e61abd2f25c44d403aefe` and the already tested source `36fc502dd61045626b98f22cfc6bb30a0da55dec`. This synchronization introduces no additional source change relative to main and requires no duplicate build merely to move the integration branch.

The original C3 `9a9bdbab`, its failures and 30 November handoff remain historical evidence. Other authors have since merged and released changes, and closed #27, #366, #380, #397, #398, #399 and #401. These issues are not reopened or reimplemented for this task. A closed issue does not itself prove a missing native acceptance case.

## Reused current-tree checks

Official Desktop run **47273667615**, attempt 1, source `36fc502d`, completed successfully on Windows, Linux and macOS. Whole-tree identity is independently checked in `current-tree-qualification.json`; exact script SHA and actual Linux executable identity are joined to the original report. This source identity allows reuse of the recorded tests, not invention of additional platform coverage.

The original small native artifact **15815790006** is retained byte-for-byte, SHA256 `77796637cbd86e9cda248fced5b8bd95f56fa60d81749d4f5a6ece2edf43a0cb`. All 30 members pass CRC and inventory hashes. The retained saved DOCX independently contains exactly `NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.` and its SHA matches the native report. The report records real input, filesystem save, application exit, new native process, reopen and Find.

The newer editor batch records three passing Presentation title save/reopen cases with SHA `6995def2...`, including a history case, and recovery after an explicitly injected save error. Its original reopened Presentation image and saved Writer image were inspected. The PPTX output files themselves are **absent** from the artifact; the script assertions and reported hashes are therefore not presented as a separate independent output-XML audit. This does not reproduce or explain intermittent issue #403. Windows/macOS build success is not relabelled as full native editing acceptance.

## Released-package baseline and bounded work

Native follow-ups will, where appropriate, use the existing signed release **2026.49.6**, source `460c5dd9fb22db337cbfcb00f49d68a88cb253d1`, release producer **47271903268**. This is separate from current main/integration version 2026.49.7. Every actual package must be independently bound before app input; release descriptions alone are not package verification.

- #403: existing owner investigates current save/flush/lifetime observability. A newer issue comment reports 24 passing Linux repetitions on release49.3; its raw 24 receipts have not been independently inspected here. No triggering state or causal product fix is established.
- Windows: existing owner prepares a bounded native template SaveAs qualification. The prior fixed AutomationId1001 assumption is not reused blindly; source/snapshot invariance, save and normal quit/new PID remain required.
- macOS: existing owner qualifies the current signed package/launch gates and prepares the smallest reused native input plan. No historical unsealed-CI signature exception, old native approval or old package is reused.
- Linux: existing owner prepares the missing bounded native chord edit/save/reopen case, without repeating the old full word-delete matrix.

No new native host, app installation, app build or live feedback submission had started at this intake checkpoint. Each concrete consumer needs exact review/input binding/allocation before execution. Finished reviewed fixes may be collected into one bounded integration round; separate independently testable issues retain their own scopes and owners. Existing branches/PRs/history and required checks remain intact.

## Additional reused browser evidence

Existing Office browser run **47273667509**, attempt1, uses the same tested source `36fc502d` and identical complete current tree `5b5cdd84`. All three host jobs succeeded. Original proof archives Linux15813566446, Windows15812814278 and macOS15812796324 were downloaded once and whole-SHA verified; exact original files remain locally retained. `browser-evidence-audit.json` joins the original source hashes (including explicit Windows CRLF checkout equivalence), production build receipts and all child report hashes.

The reports record **54 passing tab/history cases** over `/` and supported `/office/`, Chromium151.0.7922.34 on the three host OSes, plus **24 assigned Writer issue runs** (#356/#361/#362/#363) with exit0/no signal. These are bounded browser results, not native Windows/macOS editing or WebKit/Safari/Firefox acceptance. Complete emitted frontend archives were not downloaded/rehashed by this audit; the retained receipt/API/report bindings are described precisely. No new browser test, frontend build or local server was started here.

## Latest user direction

After this bounded work, prepare a recognizable controlled test build. The user conditionally permits a main merge only when a necessary product correction is finished, tested and useful. The current synchronized integration already has exactly main's tree, so it needs no main merge. QA-only consumers and experimental observer changes are not product fixes and will not be merged blindly. This instruction does not authorize a tag, release, prerelease, publication or backend deployment. The 16:00 hard stop remains.

## Native checkpoint and controlled test installer

`checkpoint-native/status.json` records actual follow-up boundaries and retained small original proof. Windows47303697506 failed before install on a wrong QA signer expectation; the actual published signer is Impertio Studio B.V. A reviewed exact-DER correction led to Windows47307900560, which verified the package and installed executable and reached its own native Save As modal. Its native Edit/Button were exposed as UIA Pane without Value/Invoke; no filename was typed, no Save invoked. That attempt remains FAIL, with forced own-app cleanup and policy/uninstaller success. Read-only Win32-lane proposal7c444a09 is separate from product code and requires implementation/review before a new attempt.

Mac47303924574 compiled the helpers and passed the synthetic denied transport, full DMG hash and all recorded Apple signature/notary commands, then failed before app start because the parser required an absent origin display line. Its small original ZIP is retained unchanged. Reviewed5530d7eb binds the exact exported public DER and its independently decoded CN/OU/UID to the same asset and keeps all Apple checks; a second explicitly allocated run47310611915 was accepted and queued. This is not yet a native edit/save/lifecycle PASS. Spreadsheet remains outside this Mac scope.

Linux allocation2 was never pushed and used zero hosts because a full25-minute runner window could no longer fit. Allocation3 uses the same reviewed cc99c9a5 code and a fresh bounded administrative request; it is not a native result. The executable #403 research harness455cd0c1 and derivedsource d267419d are under independent review; actual trace-acceptance counterexamples are being repaired before any research build. No causal product fix is established.

The ordinary current-tree Windows2026.49.7 installer is locally ready, byte/CRC/SHA verified and actually NotSigned. Its manifest is retained here; installer bytes stay outside Git at `.local/testbuild-2026.49.7-8affd5aa-20261204/`. It was not installed or launched locally. Installation can replace the existing same-identifier app; native followups above remain incomplete and use the distinct signed49.6 baseline.

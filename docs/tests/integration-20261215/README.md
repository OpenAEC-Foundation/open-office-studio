# Integration — 15 December 2026

## Current frozen round

Latest explicit user deadline: hardstop **15:00 CET /14:00 UTC**, wind-down14:40, evidence/push/cleanup14:50. This replaces the earlier provisional15:20 below. Every fresh allocation must fit its unchanged full work, queue and cleanup/upload budget before these earlier limits; no automatic resume.

Latest observed main is `5ba360f9e5b6c9a91933a769cd8a72254cc125a0` from release-preparation PR451. Its exact nine-file difference from the earlier main is version/Cargo/config metadata and release notes only; this integration task did not merge or publish it. Existing APP747/50.2 and APPb214/50.2 remain frozen rather than silently becoming the 51.1 release source.

The first dedicated #447/#448 allocation [49534406186](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49534406186), QA `bc14033e`, failed its mandatory preflight on all three platforms **before Chromium, production builds or UI input**. Windows/Linux were18/23 with all six entry controls passing; macOS was14/23, with four additional temporary-fixture failures. The separate shallow QA clones lacked historical APP/consumer/Q4 test objects, and the inherited LF environment affected the deliberate CRLF model. The Mac path-alias interpretation remains source-conditioned because individual child stderr was not retained. All three original twelve-member artifacts are in `feature447448-allocation1`. A narrowly reviewed R2 is being prepared; the original failed allocation is consumed, with no identical retry.

Local Windows short timeout models also exposed taskkill quota/timeout failures. Their original unconfirmed cleanup statuses are not changed to PASS; exact test PIDs were subsequently absent. Four synthetic model directories remain as evidence. Automatic approval review refused two reviewer recursive-cleanup calls with only `blocked by policy`, without further reason; no bypass or service/quota change was attempted. No local GUI, clipboard or screen-recording session was started.

Current candidate is PR [450](https://github.com/OpenAEC-Foundation/open-office-studio/pull/450), application `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea`, tree `c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb`, based on main `f7681531`. It contains only the seven independently reviewed source/test files for #444, #447 and #448. Combined targeted tests: 90 PASS; full non-incremental TypeScript PASS. Normal three-OS project run [49522769341](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49522769341) and browser run [49522774098](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49522774098) were explicitly started once on this point. Dedicated #447/#448 UI consumer integration is in source preparation/review, not yet executing. Main merge permission remains absent for this candidate.

PR450 is now **draft / not main-ready**. Existing browser regression jobs passed on all three OSes. Windows and macOS project jobs passed; Linux failed at `scripts/proef-native-editorbatch.py:423`, waiting for A2 after ordinary Enter on `Rasterproef`, before Spreadsheet Ctrl+S or persisted XLSX/reopen. The Writer native basis round trip and earlier Presentation/Writer batch subsets passed. The same A2 boundary occurred in an older C1 run, but no shared cause or candidate regression is proven. Original Linux job log, all four small package/native artifacts and exact API/source joins are retained in `candidate3/project`; no large Office ZIP was downloaded. Independent current proof qualification and a bounded diagnostic proposal are in progress. There is no identical retry or feature-specific native acceptance claim.

Presentation #443 is held outside PR450. All three original artifacts of run `49517132712` are retained in `presentation443-allocation3`. Each saved baseline and preceding title-edit checkpoint; all platforms produced byte-identical PPTX pairs. The edit adds `normAutofit(fontScale=85000, lnSpcReduction=20000)` as well as the intended title text. That semantic change is not equivalent to a literal inheritance copy or lexical serialization. The layout operation was never reached. Independent source follow-up `ddc252ec` now explains the pinned SDK's save-time Normal-autofit refit; the exact numerical fit is not independently reproduced. The original failures remain unchanged. A narrow, source-bound title-precondition correction is prepared on child14d38d3e/root assembly22676a4a, with 38 pure controls; it still needs global entry supervision and independent review before any allocation. App, fixture and later layout/history preservation criteria remain unchanged. PR446 remains draft; earlier source/project results are retained below.

PR [446](https://github.com/OpenAEC-Foundation/open-office-studio/pull/446) freezes application `b214cc9fb7554954a385b8e69cdcb694eea51b2a`, tree `fa11de220d3207aaaaea4d999ade62932101f1d6`. Its 14 changed files exactly match the separately reviewed #443 and #444 sources. The combined 84 targeted tests and full TypeScript check passed. Existing browser regressions passed on Windows/Linux/macOS and Presentation ODF checks passed on Linux. All three desktop project/package jobs passed in [49503134467](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49503134467). Small-report qualification is retained independently in `450c1345`: Mac codesign verification remains FAIL; Windows native interaction is not tested, and Linux native smoke has explicit lifecycle/output limits. No native layout interaction or live CalDAV-server acceptance is inferred. No main merge or release has occurred.

The first new layout production-UI run `49509071588` failed in the QA layer: Linux reached file upload with a Uint8Array where Playwright requires Buffer; macOS full-history checkout timed out after two minutes; Windows also failed its case step. Original artifacts, request, clocks and the Mac job log are retained in `presentation443-allocation1`. No first saved layout checkpoint was accepted. QA child `11273533` addresses payload transport and uses bounded depth8 checkouts with the required base commit retained; source review and any fresh allocation remain separate. The APP is unchanged.

The second layout UI run `49512883393` qualified startup and opened the fixture on all three platforms. Each reached baseline Save As, then the driver timed out locating the exact label `File name` (the real label also contains `.pptx`). No save checkpoint, layout edit, Undo or hosted-case acceptance was reached. All three original artifacts are retained in `presentation443-allocation2`. The new fixed, unique owned filename target and earlier deadline caps are being closed on QA `4272681c`; APP remains unchanged.

Next-round #447 Navigator optimization has independent source/WASM review `bd7b00ad`, with real UI acceptance still open. Next-round #448 workbook-region Ctrl+Enter input has independent source/WASM review `e82de74b` (34 checks), with browser/native input acceptance still open. Neither is included in APP `b214cc9f`. #400 current-core 71 checks passed without reproducing a remaining application fault; original input bytes and actual refusal/recovery UI coverage remain gaps (`a1310017`). Specifically approved PR449 passed all three project jobs and was merged normally as `f7681531b1921820d84f06d5c2f50e32cb772f3f`; only AGENTS.md changed. Other PRs have no new specific merge permission from that approval. No release was performed.

CalDAV-only PR445/source `8f6632e0` completed its separate three-OS project workflow successfully in run49496635775. Those results are not substituted for the combined candidate.

Native #435 has three retained actual failures, each with a fresh reviewed source and allocation. R1 retained only the nine-character prefix with no paste event. R2 stopped before input on three visible owned windows without enough descriptors. R3 correctly selected the document window and completed its first real input/save/normal exit, then Windows denied foreground activation for the second lifetime. Its preflight trace contained both `beforeinput` and `input` for the final `5`; the separately reviewed `846e` predicate child does not fix that actual R3 failure. Canonical rich paste, history and final reopen remain unqualified. The original complete artifacts and independently hashed audit receipts for R2/R3 are in `native435-allocation2` and `native435-allocation3`. Forced cleanup is retained, not counted as normal quit. No next host allocation is implied.

The following intake text records the initial state, before the additional parallel product scopes were selected.

Fresh `origin/main`: `e482327ef97da7eded8a8ae98698a02f729b9abe`, tree `1b617b6628191e19e6628a1b46ac9f809aafb502`. The only observed open PRs at intake are the existing draft PR317 and PR116; neither is included in this work.

The explicit continuation scope is one automatic, isolated Windows no-build qualification of the remaining #435 immediate-prefix native case. The existing advice chat remains sole QA author and the existing #433 validator remains independent reviewer. The integration chat is the sole CI dispatcher/main coordinator. No local GUI, clipboard or capture; no application edit or release action.

The application under test remains C2 `55944b6442c90074f53e9c02659993582a575710`, tree `daa88666552ce6194da294643d77d0e9c0b1616a`, version50.1 developer package. Its product fixes were merged by PR441 as `f8d273c3`; the later main/version50.2 tree is not silently substituted. Reuse valid C2 evidence instead of rebuilding or rerunning the six passing production-browser routes.

Package: official Windows artifact16512045512,74181136bytes,SHA256 `70be23073bbc425fcaca10ff4ff058c10a74560d38a43441570fcc85420c4a1a`. Installer SHA256 `07829d75ea57100a50462211d2220f6fe62ea072e078b4786ae187996865f717`; installed PE SHA256 `317671ee383cf3cf42a2bd7e4ec39ad38241fce9df417db905771ab2b8927428`. Actual NotSigned is a development-package fact, not release-signing acceptance.

The reviewed December11 QA code pin is `9201fc46514d0fb3a34739174c12465032baf52b`, later docs handoff `34b5ed11cdbfb9b673f5949be8730193de13738c`; reviewer `662e28e9f65d80963238cf335a2e9d33fe6ec26f` qualified implementation only. That day's14:30cutoff was missed, so no allocation or native test ran. New date/source delta, independent review and one fresh coordinator allocation are required before execution today. The original oracle failures and driver limits stay preserved.

Provisional conservative round limits: wind-down15:00CET, evidence/cleanup15:10CET, hardstop15:20CET; each proposed host must fit its full original execution/evidence/cleanup budget. No automatic retry or resume. User steering can replace today's limits explicitly.

#403 remains PARKED by explicit user decision in `d3f488a5`: no analysis, tests, builds or allocations unless a new actual report/reproduction of the same fault arrives within a then-authorized task. Retain all old evidence and leave it unresolved. The backlog reader only proposes bounded useful work; no new product claim or issue write is inferred from that intake. Other PC retains release ownership.

## First automatic native result

[Run49493713109](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49493713109), attempt1/job152366384163, failed after a real first native save: no paste event was observed and the actual DOCX retained only `CONTROL: ` (nine characters). The package/source/focus and OS clipboard readback receipts qualify; real preflight input/save/normalexit0/newPID visible reopen passed. Both preflight PIDs exited normally; the main-case PID was force-cleaned after failure. The original16-member355476-byte artifact and independent audit are retained in `native435-allocation1/result`. There is no formatting-cause finding and no Undo/Redo/final-reopen acceptance. No automatic retry; any necessary source correction and fresh allocation remain separately reviewable.

## Parallel product scopes

Child#443 improves history preservation only when applying an existing layout to one slide with resetOFF. The original layout-placeholder geometry proposal is DEPENDENCY_NOT_READY because public SDK layout targets are rejected. Child#444 addresses independently reproduced CalDAV href deduplication after normalization, preserving the first calendar metadata and existing protocol filters. Each has one separate author/branch; no new candidate or merge is implied by these scopes. #24 NVDA is NOT_READY because no actual audio/receiver lane is qualified; its source-only feasibility proof is `0011f488`. No NVDA host or local desktop/audio operation is approved by that report.

## CalDAV candidate1

PR445/source8f6632e0 is frozen independently of the Presentation work. Independent reviewe568bae4 reports59 targeted tests and SOURCE_REVIEW_PASS_WITH_PLATFORM_LIMITS; author51 tests/TypeScript pass separately. Run49496635775 now performs the normal project workflow on Windows/Linux/macOS with the same explicit PR-head checkout. Build success will not be promoted to native CalDAV/server UI acceptance. No main merge or publication has occurred. New Presentation changes cannot be added to this source without a new candidate and required checks.


## Actual targeted results at 13:30 CET

Frozen APP747f / QA5fb run49538193780 completed with all three 23-check preflights passing, then failed at the first Navigator BRAVO focus/current-heading wait. No document edit/save/history/reopen, Spreadsheet448 case or hosted route was reached. This is a retained real failure, with cause pending source/driver qualification. Normal Linux native A2 failure remains separate.

Frozen APPb214 / QA6c run49538627432 completed: Linux and Windows recorded both-route layout/history/save/reopen PASS; macOS stopped with select value layout7 instead of requested layout1 before Apply. All three 46-check preflights passed. Independent actual package/content audits are in progress. Both complete original three-platform artifact sets are retained here. No identical retry or main-ready claim.

Latest observed main e71 is an external PR445 merge after external version preparation PR451. Its CalDAV blobs were already included in the frozen candidates. Neither application point is retargeted to version51.1. Root performed only the separately authorized PR449 merge, no release. Hard stop15:00CET, wind-down14:40 and evidence/cleanup14:50 remain binding.


## Final reviewed targeted allocations

At12:47UTC the coordinator dispatched exactly one fresh allocation per reviewed correction: feature run49543474231 (QA3e2d00a3/APP747f) and layout run49543482075 (QAbf68c681/APPb214). Absolute end13:35:24/13:35UTC is before14:40CET wind-down. Fresh actor/ref/main/queue/source/review/hash checks passed. Mandatory CI preflight is24/56 checks respectively; no result is assumed. The independent R2/R4 content audits and new source-review receipts are retained in reviewed-inputs. No change to app points, product scope, old failures, native Linux A2 blocker or merge permission.


## Targeted runs completed

Presentation run49543482075 is SUCCESS on all three runners and both routes, with56 preflight checks per OS and54 saved PPTX checkpoints. Independent final Windows content audit is pending; Linux/macOS exact XML/history/reopen checks pass. This remains browser-only acceptance and does not imply native layout UI or release signing.

Feature run49543474231 is FAILURE on all three runners after24 preflight passes each. Actual portal focus, BRAVO navigation and Q edit succeeded. The observer then used whole dirty-tab text (including the hidden unsaved-changes label) as a bare filename and rejected the still-focused input before Undo. No save/reopen, Spreadsheet448 case or hosted run was reached. Independent actual audit d2d21a99/4c7dfdf3 preserves all failures and cleanup limitations. The separate corrected consumer c65e47c7 is source-only next-run preparation, not taken into the frozen QA or executed today. Full allocation intake closed12:52UTC.

PR452 is the only new specifically authorized merge scope: README nine-language count and one separated CalDAV duplicate regression test, sourcea3867f3a. Source review passes; regular three-platform PR run49543987863 is still running. No application code changes, new native feature acceptance or publication is claimed. Incomplete owned CI must be cancelled by13:35UTC for safe wind-down.


## Independent final targeted audits

Presentation audit3447f28c/dd06aa5c independently closes all54 PPTX checkpoints and twelve original images across three OSes/two routes. Actual56-check preflight, source/served build receipt, strict XML preservation, history, fresh-context save/reopen, own exit and browser/server/context cleanup joins pass. Physical HID, native app layout UI, full-document fidelity and signing remain outside this bounded result. PR446 stays draft without specific merge permission.

Feature auditd2d21a99 preserves all three real R3 failures; there is no saved/history/reopen/Spreadsheet448 acceptance. Consumer c65 has independent next-run-only reviewe787e610/9937b2fe (38+22 pure checks), but is not integrated into QA3e or executed today. No automatic resume. PR450 remains draft and additionally blocked by the separate native Linux A2 failure.


## Safe final handoff

See [FINAL-HANDOFF.md](FINAL-HANDOFF.md). PR452 merged as75cf4eaf after all three regular jobs passed; merge tree equals the tested tree. All owned jobs and reviewers completed. PR446 remains separately unmerged despite bounded browser acceptance; PR450 remains blocked. No automatic resume or release. Local model temporary-directory policy restrictions remain explicitly retained.


## Explicit new instruction at14:17CET

The earlier safe stop remains historical. Alper explicitly authorized five bounded parallel follow-ups:447 dirty-tab observer,448 saved-value automatic acceptance,Linux450 A2 diagnosis,66 chart-regression gaps,and read-only release intake. Existing owners are reused; no broad CI/local GUI/403 work/main merge/publication. Wind-down14:40CET,evidence/cleanup14:50,hardstop15:00 remain unchanged. Results will be recorded separately in ADDENDUM-1417.md; no automatic continuation is granted.


## Five targeted follow-ups completed

[ADDENDUM-1417.md](ADDENDUM-1417.md) is the final result of the explicit14:17CET instruction. SixSSR447 checks, two448 handler/persistence tests with12independentXMLpasses,24LinuxA2sourcechecks,36chart-enginechecks and read-only release intake completed. No new product change, main merge, broadCI, native/UI acceptance or publication. All proof branches are pushed/remote-verified and work stops safely without autoresume.

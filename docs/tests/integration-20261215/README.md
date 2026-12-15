# Integration — 15 December 2026

## Current frozen round

Latest explicit user deadline: hardstop **15:00 CET /14:00 UTC**, wind-down14:40, evidence/push/cleanup14:50. This replaces the earlier provisional15:20 below. Every fresh allocation must fit its unchanged full work, queue and cleanup/upload budget before these earlier limits; no automatic resume.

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

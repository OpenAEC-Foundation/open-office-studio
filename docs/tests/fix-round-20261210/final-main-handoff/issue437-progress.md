## Current result — 10 December 2026

The bounded line-slicing improvement was merged through PR #438 to main 588978d5feeaea806c02d41885d23772713409a8, tree 1a641900267f261000bb933d31d55b801e47613c, exactly matching tested application 06463900. The normal core rebuild reproduced the qualified binaries byte-for-byte; 127 targeted Rust checks in 13 groups, ABI checks, formats/matrix and three-platform desktop/browser checks passed.

Four controlled private application runs (A/B then B/A), identical frontend with only the two qualified kernels changed, measured third-paste engine time 7.716/7.552s before versus 1.885/2.174s after. Original images repeat the improvement in glyph visibility, without claiming their scheduled labels are actual paint times. All 12 saved DOCX outputs independently preserve exact final/Redo 60632 and Undo 30316 characters, with fresh-context readback, actual loaded/reopened kernel hashes and bounded clean exits. [Actual runs](https://github.com/OpenAEC-Foundation/open-office-studio/tree/aad3400eda328b51248e9fdbe2c3940f50137519/docs/tests/writer-paste-performance-20261210/app-ab-allocation2), [independent data/source review](https://github.com/OpenAEC-Foundation/open-office-studio/blob/445cc2693c27f101b26c439e3a85c821f4983913/docs/tests/writer-paste-performance-20261210/ab-data-review/audit.json).

This issue remains OPEN for the additional native comparison and follow-up limits. The new Windows installer is byte-qualified but its local native comparison awaits exclusive PC availability. Current Linux native smoke is bounded; current macOS proves open/reopen rendering but does not establish edit/save/history/normal Command-Q, and the development-stub strict signature fails. No missing native or signing result is counted as PASS. The private A/B output is not distributable. This does not close #366/#433/#435/#403 or establish that every host/render delay is eliminated. No release/publication was performed.

## Original investigation and acceptance scope

## Scope

Remove repeated whole-run UTF-16 scans while Writer constructs display lines for a long paragraph. Reuse/backport upstream betteroffice PR2351 rather than introducing a separate algorithm. This is a bounded performance enhancement; it is not the page-counter defect in #366, the paste-intent defect in #433, or rich-format range mapping in #435.

## Environment and independently reproduced evidence

- Application `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree `a7c901fc4462c70667e40012f157b606eccea3c0`, development version 2026.50.1, pinned SDK 0.5.1/core `4e982c3aea0065578604c3fe7727938533888f66`.
- Windows, local headless Chromium, 1366x900, normal CPU rate, spelling enabled. Research instrumentation and its overhead are explicitly retained; these are not ordinary production/native timing measurements.
- Synthetic 7,579-character seed, three actual select/copy/end/paste doublings to exactly 60,632 characters and 15 pages. The new page shows red spelling underlines without glyphs at approximately 6.5 seconds, then becomes readable during idle without additional input. Independent ZIP/XML and fresh-context checks preserve the exact text.
- In one separately instrumented profiler run the third paste spends 4,024.3 ms in the engine, including 3,257.1 ms display construction, 527.1 ms measurement and 82.3 ms pagination. Later synchronization/background construction also cost time. Font loading events were absent in those windows; other font CPU work is not excluded.
- An earlier native Windows observation had a similar temporary glyph omission and stale AX count, complete at the next observation around 36 seconds. It is separate evidence, not proof of the same internal cause or the original #366 reproduction.

The frozen helpers repeatedly count/slice the complete run for each line/cluster. Upstream [PR2351 / commit 065ebbaa](https://github.com/openooxml/betteroffice/commit/065ebbaab4416988f37e501505cbb2f648773e40) introduces shared `RunTexts`/`Utf16Index` for this long-paragraph case. A separate standalone algorithm comparison is useful but does not establish a full-crate compile, WASM ABI compatibility or application speedup.

[Immutable investigation and preserved failures](https://github.com/OpenAEC-Foundation/open-office-studio/blob/ff0c63c3a1171a3a9b396e63ca99397d92507fed/docs/tests/writer-paste-performance-20261210/README.md), [source-only backport proposal](https://github.com/OpenAEC-Foundation/open-office-studio/blob/ff0c63c3a1171a3a9b396e63ca99397d92507fed/docs/tests/writer-paste-performance-20261210/backport-proposal/README.md).

## Reproduction

1. Use the fixed source, source-qualified fonts/dictionaries and canonical fixture in the linked dossier.
2. Build the research configuration with `pnpm exec vite build --config scripts/writer-paste-diagnostic.config.ts`.
3. Run `node scripts/meet-writer-paste-diagnostic.mjs baseline` with fresh contexts and genuine browser keyboard copy/paste. Keep profiler and diagnostic presentation modes separate.
4. Preserve original screenshots, worker timing metadata, saved DOCX and independent XML/fresh-context results. Do not force rendering with Undo/Redo during the measured idle interval.

## Expected behavior and acceptance

- Avoid repeated whole-run scans/copies across display-line slices by reusing the existing upstream solution on the exact frozen core.
- Preserve existing math, fields, whole-label footnote/endnote handling, story limits and input/Undo behavior. Preserve Unicode, surrogate boundaries, combining sequences, RTL, empty and out-of-range slice semantics.
- Run the new actual full-crate UTF-16/resolver tests together with all existing pinned producer groups. Build both kernels with the pinned toolchain and retain exact source/patch/artifact hashes and unchanged JS/WASM import/export contracts.
- Compare the application before/after on the same canonical fixture and route with measured engine/display phases. Separately report visible glyph readiness and remaining host/background work; a faster helper alone does not close the visual delay.
- Independently verify text and formatting, Undo/Redo, save and fresh-process/context reopen. Preserve any failed or confounded controls.
- Record Windows, Linux, macOS and the supported browser routes on one resulting application point, explicitly retaining unavailable or blocked checks. A build is not native functional acceptance.

## Coordination and duplicate boundary

One author: the existing Writer performance/advice chat on `codex/writer-paste-performance-20261210`. The integration chat owns review, any bounded producer allocation and main intake; the other computer owns releases. No bundled WASM or application fix has been installed by this source-only proposal.

Open and closed searches for Writer performance, paragraphs, paste slowness and glyphs included descriptions of #279, #303, #327, #366, #365, #359 and #355. Their scopes concern cursor/language/spelling observers, a minutes-stale counter, resource-limited opening or native graphics/capture. None is this bounded repeated UTF-16 line-slicing optimization. No broad issue is reopened and no new umbrella is created.


## Current result — 10 December 2026

The bounded UTF-16 line-slicing improvement is merged through PR #438 to main 588978d5feeaea806c02d41885d23772713409a8, tree1a641900267f261000bb933d31d55b801e47613c, exactly matching tested head06463900. Actual core127checks/13groups, reproducible kernels/ABI, formats/matrix and three-platform desktop/browser checks passed.

Four controlled private application runs (A/B then B/A), identical frontend with only the two qualified kernels changed, measured third-paste engine time7.716/7.552s before versus1.885/2.174s after (71–76%less). Original images repeat earlier glyph visibility. All12real saved DOCX independently preserve exact final/Redo60632 and Undo30316 characters; actual loaded/reopened kernels, full graphs and bounded clean exits were checked. This is a local Chromium comparison, not a universal/native percentage.

After explicit PC availability, the additional Windows old0be versus0646 native functional comparison passed: real input/Undo preflight, three doublings, exact8x/4x/8x save checkpoints, six observed normalexit0 lifetimes and visible fresh-process reopen. New installed EXE85120512B/SHA6641dd39de0afafae3a0cff6e55d541ad397e38f85092029ad0e4ceaa9764967, version50.1/NotSigned. Both native first captures already show glyphs; actual completed observation windows differ (~13.7s old/~9.3s new), so no exact native latency,4.4s gain or native71–76%ratio is established. The old large-process path/birth was observed in the operator tool but has no original separate JSONreceipt; that provenance limit is retained.

[Four browser runs](https://github.com/OpenAEC-Foundation/open-office-studio/tree/aad3400eda328b51248e9fdbe2c3940f50137519/docs/tests/writer-paste-performance-20261210/app-ab-allocation2), [independent browser data/source audit](https://github.com/OpenAEC-Foundation/open-office-studio/blob/445cc2693c27f101b26c439e3a85c821f4983913/docs/tests/writer-paste-performance-20261210/ab-data-review/audit.json), [native original records](https://github.com/OpenAEC-Foundation/open-office-studio/tree/44e7e2a3bd68bea45a3afda7f7a5e364a12e3797/docs/tests/writer-paste-performance-20261210/native-windows-comparison), [new native data audit](https://github.com/OpenAEC-Foundation/open-office-studio/blob/6e54e6c89c792798e2894f7ccef56f036aaec7c4/docs/tests/writer-paste-performance-20261210/native-data-review/new-candidate/audit.json).

The kernel enhancement is in main; this issue remains OPEN for precise native-latency/platform follow-up. Linux native smoke is bounded; macOS package/open/reopen rendering does not establish native edit/save/history/normal Command-Q, and strict development-stub signing fails. Missing results are not PASS. After this freeze another PC merged PR440; current main is 6b3affdc39376ae0d99e43db52381f40e791bf4e, treebc1d5a38051d6f0b07fc5ae8aa7f2a8a23cc416b. The results above remain qualified for06463900/588978d5; later co-editing changes are outside this frozen round. No #366/#433/#435/#403 closure, release or publication is inferred. All owned applications/browsers/monitors and the control runtime are closed; no automatic continuation.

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


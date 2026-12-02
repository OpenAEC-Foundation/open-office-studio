# Spreadsheet chord rendering — #380 follow-up intake

This branch selectively reuses the released implementation; it does not create a second chord implementation. It starts at frozen integration `7d34e682694dd5c9f4afaf525abd1627863e9883` (version2026.48.2). Product/test/fixture/harness selection is commit `b82cac17` on `codex/followup-chord380-d410-2026-11-30`. Root alone integrates the next candidate; frozen7d34, main, tags and publication remain untouched.

All16 selected blobs equal original handoff `3df5ec0314c8af95da4bc35324baa55a136e0b85`, including its four product files, geometry test, genuine fixtures and existing browser/XML harness. Product implementation originally came from `cbaebf81c7e5926d545fd77ca8f4b83703304854`. No old CI workflow, dependency, catalogue, runtime, editor or version change is imported.

The actual curved chord and closing edge use both literal angular adjustments. SVG and the existing print canvas share ellipse geometry; major/minor, zero wrap, equal-angle/full-turn and invalid/ambiguous inputs retain the original coverage. The feature reads shape metadata while preserving preset/adjustments/style/rotation/flips/anchors/groups and unknown XML. Unsupported formulas remain explicit preserved unknown objects.

## New local checks

On Windows, all25 focused source/engine tests across4files pass, with zero failures/skips; `pnpm exec tsc --noEmit --incremental false` exits0. This includes genuine converted-source identity and engine edit/UndoRedo/save/fresh reopen/object-part preservation. Tests ran on the working tree subsequently committed unchanged as `b82cac17`; exact selected Git blobs are bound in [intake-result.json](intake-2026-11-30/intake-result.json). [Source check details](intake-2026-11-30/source-checks.json) record commands, assertions, tool versions and original local report hash. Dependencies were installed only from the local offline store, with scripts ignored and zero downloads.

These are source/engine checks, not installed native-app acceptance. No browser/server, GUI/capture, CI, package download or app build was started.

## Reused historical proof and precise limits

[Original retained evidence](https://github.com/OpenAEC-Foundation/open-office-studio/tree/3df5ec0314c8af95da4bc35324baa55a136e0b85/qa/sxc-chord-render) remains unchanged on the original branch. Its official ZIP and17 raw members plus six saved XLSX were independently rechecked locally today. Tested historical source was `42d161a3d494fb56fa159501a510a34ac95f6fd0`, tree `436d8f94c68b8fb5d9b6b23c6dd8485502f1bfd6`, version2026.48.1; run45171202941/job137680896372/artifact14817341148, ZIP SHA256 `8598a2e4bf252395f86c8d6e6a4317a4a65161dc0805fc0e3998ca051137af55`.

That proof covers actual Chromium through Vite development `/` and `/office/`: genuine converted XLSX, visible curved source geometry, focus/save preflight, normal edit/UndoRedo/SaveAs/download and fresh-context reopen. Independent XML checks preserve original object parts and verify original C13 plus new H1 marker and I1 formula/cache42.

Four production print-canvas component cases had zero mismatches over156880 sampled non-boundary pixels; the minor case had245 interior points. Antialias boundaries are excluded. These are component-rendering results, not a native print dialog or complete PDF workflow. Original setup/coverage failures remain historical failures.

No historical result is relabelled as a browser/native pass on this follow-up or on the next combined candidate. In particular there is no direct browser SXC conversion, optimized hosted-build, installed Windows/Linux/macOS or complete SXC appearance acceptance here. Broken/alt GIF preview, converter radio/TextBox loss and small width differences remain separate limitations.

## Next acceptance allocation

Wait for integration's exact new common candidate and explicit platform/host/package allocation. Do not run these from an unallocated host or trigger a separate app/Mac build.

- Browser: retained `browser.mjs` plus `audit_outputs.py` can recheck the supported XLSX routes and print canvas after allocation. Optimized hosted coverage requires its real separately allocated route.
- Windows/Linux/macOS: authenticate the new package/source/version/producer/job/attempt/hash/installed identity first. Reuse valid driver controls; actual curved geometry, edit/UndoRedo/save/full quit/new-PID reopen and independently unchanged original object XML remain required. Existing owners run each platform; no second Mac operator is claimed here.

Source/intake/test preparation is ready before the30November15:30CET target. Full closure depends on the new freeze and allocated platform evidence, and is not promised by this branch. #380 remains open. See [the complete intake and remaining-check mapping](intake-2026-11-30/intake-result.json).

# Issue 66: default-engine XLSX preservation invariant

Result: **PASS for this single invariant; no new product bug reproduced.** The source is fresh `origin/main` `75cf4eaf6612afc769c03cad7110a9a363c304ca`, tree `e0a95820030b3187374f77d8e128c10fe394c32d`, version `2026.51.1`.

Existing axis/trendline tests exercise parsing, writing and previews. This added test uses the application's default bundled spreadsheet WASM and the public workbook API. Starting with the existing blank XLSX template, it creates a two-series chart with secondary value axis, explicit axis bounds, a linear trendline and one unknown extension. An unrelated Z31 edit is saved, opened in a fresh workbook handle and saved again. The entire chart XML and drawing part remain byte-identical; chart metadata/references and the saved cell are also checked. The three original ZIP outputs were retained before the corresponding assertions.

Commands on this branch:

```text
OOS_CHART66_PROOF=.local/chart66 pnpm exec vitest run src/grafieken/engine-behoud.test.ts src/grafieken/assen.test.ts src/grafieken/trendlijnen.test.ts
pnpm exec tsc --noEmit
```

Results: **36 tests passed** (new invariant 1, axes 19, trendlines 16); TypeScript exited 0. `tsc.log` is intentionally empty. The exact existing lock was reused without choosing another SDK version. `result.json` includes canonical Git and working-file hashes; the test uses default vendor initialization, with `OOS_REKENBLAD_WASM` unset.

Independent Python stdlib ZIP/XML checks confirm CRCs, unique parts, the two value axes, trendline, unknown extension, complete chart/drawing part preservation, and Z31 in both saved outputs. Run `python verify-evidence.py` here to repeat those retained-byte checks.

Application boundary: `src/editors.tsx:490` registers an export that waits for `api.version()` then calls `werkboekBytes`. `src/lint/rekenblad-filter.ts:649` adds filter, cell-note/drawing anchor, raster and split preservation around `api.save()`. That application wrapper was inspected, **not executed** by this engine test. Therefore this is neither an app-save nor a browser/native result. It also does not qualify chart rendering, ODS, all chart types, imported real-world fixtures or full [issue 66](https://github.com/OpenAEC-Foundation/open-office-studio/issues/66) acceptance. No issue was created or changed.

The audit initially assumed shared strings, but the actual saved XML uses inline strings. The independent reader was corrected to read the observed valid encoding; no workbook, product code or acceptance criterion changed. No app, browser, driver, native host or capture session was started; all owned workbook handles were disposed in `finally` blocks.

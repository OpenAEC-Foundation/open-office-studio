# Chart source edits through app workbook save — #66

**PASS for the bounded Node/WASM route; no product defect reproduced.** This is a separate follow-up to draft PR453. That branch and its `engine-behoud.test.ts` remain unchanged.

App source: `75cf4eaf6612afc769c03cad7110a9a363c304ca`, tree `e0a95820030b3187374f77d8e128c10fe394c32d`, version `2026.51.1`. Tested leaf: `c53fcc12edea9d5391e4ce26b09d0b0dad87f090`. Package/lock/product files are unchanged. The actual default app WASM SHA256 is `5ec2ba8b546a73d1f0bc72c5659608e8496dbbdc707b6358b234f889919bfeec`.

The new test uses the real `bereidOpenen` engine decision, all four byte preprocessors from `editors.tsx`, public source readers for filters/notes/drawings/splits, the public `WorkbookHandle`, and the actual `werkboekBytes` wrapper. Its save delegate is bound to the real handle. It does not replace the wrapper, populate private maps, or substitute a converter output. The no-converter guard is terminal.

The own synthetic XLSX contains a regular-sheet line chart, two series with distinct primary/secondary axes, a linear trendline, and an unknown chart extension. The test edits B2 to 77, C3 to `=B3*2` (cached 28), B1 to `Hout`, and A3 to 2030. It saves through the app wrapper, opens those actual bytes with a fresh handle through the same pipeline, and saves through the wrapper again. Both handles and the seed are disposed; public split state is removed.

Both outputs contain the actual changed cells, formula/cache, updated series names/categories/numeric caches, original source references, axis definitions, trendline, unknown XML, and drawing relationships. Only the four declared cells, verified scalar cache texts, and the expected `_OpenAEC_NumberLocale` metadata may change. The remaining ten OPC parts are byte-identical to source. All thirteen first-save parts are byte-identical after fresh reopen/resave.

`audit.py` independently reads the original ZIP/XML with Python's stdlib, without app/vendor parsers. It checks CRC, part topology, relationship targets, literal source/output cell/cache expectations, cache point indices, complete remaining XML, and all unchanged parts. Ten corrupted cache/reference/axis/trend/unknown-XML/cell/relationship controls are rejected. Raw XLSX outputs are written before assertions into a new directory; an existing explicit proof directory is refused. Original retained reports are marked `-text` to preserve their bytes in Git.

Validation on the tested leaf:

- One targeted real default-WASM app-function regression: PASS, no skip.
- Independent ZIP/XML oracle: PASS; ten negative controls rejected.
- TypeScript `--noEmit`: exit 0.
- Initial test-setup failures (wrong `Pakket` method and wrong assumption about chart drawing objects) remain preserved and classified separately in `review.json`.

The actual drawing loader returns zero objects for chart frames: `tekenobjecten.ts:476–478` leaves charts with the engine. The fixture has no filter, comments, split, or raster preference; their public source readers receive the actual bytes. No private state was added to force a preservation pass.

This test commits changes through the public engine API. It does **not** mount React, execute pending keyboard-input/flush/version guards, or qualify focus/browser/native save dialogs. UI-dependent raster initialization and chartsheet loading are outside this regular-sheet case. The retained SDK source witness shows its save guard delegates to the underlying handle, but those guards were not executed here. Local Windows Node/WASM is not Linux/macOS/native acceptance; local WSL is unavailable. Rendering, trend-equation numerical fitting, ODS, arbitrary charts and full #66 completion remain unqualified. No issue status, product source, CI, app build, browser or native host was changed or run.

Reproduce the targeted automatic check using the repository's locked dependencies:

```sh
node node_modules/vitest/vitest.mjs run src/grafieken/app-bewaarroute.test.ts
node node_modules/typescript/bin/tsc --noEmit
python3 docs/tests/2026-12-18-chart66-app-save/audit.py .local/ACTUAL_NEW_PROOF_DIRECTORY --self-test
```

`OOS_REKENBLAD_WASM` must be unset. Optionally set `OOS_CHART66_PROOF` to a new, nonexistent output directory. With no override the test creates a fresh `.local/chart66-app-save-*` directory. The checked-in `proof/` directory retains this run's source and both actual outputs; `review.json` binds their bytes and the canonical Git source inputs.

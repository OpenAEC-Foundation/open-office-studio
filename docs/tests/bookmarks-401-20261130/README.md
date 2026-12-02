# Writer bookmark coordinates — #401

Product fix: `7173b585e94b972d5bfcfa70f58eb0324a5c9294`.
Additional paragraph-reset regression: `349b7b378fdd0a1b43f34bcc99546a266847b0d9`.
Base: integration candidate `7d34e682694dd5c9f4afaf525abd1627863e9883`, version 2026.48.2.
PR: https://github.com/OpenAEC-Foundation/open-office-studio/pull/402

## Cause and change

The bookmark stores a visible-text offset. The session selection also counts
block embeds: the table before `BODY target tail` adds one raw unit. Passing
text offset 5 directly as raw offset 5 inserted before the space at visible
offset 4. The bookmark resolver now maps through the current paragraph's actual
segments. Inline objects still count once in both coordinates; block counts reset
at every paragraph, including paragraphs without bookmarks. Other Go To targets
and the runtime are unchanged.

The original P5 native failure and independent pre-fix engine/adapter evidence
remain unchanged on `codex/windows-bookmarks-diagnosis-20261130` at
`73f9acceb33d9750332edd87797c620b5be31893`.

## Completed checks

- 20 focused Vitest cases pass with the production WASM. These include body
  targets before/after one or two tables, start/end positions, table cells,
  inline tab/line break and page break controls, paragraph reset, invalid
  metadata, live edits, Undo/Redo, and saved DOCX reopen.
- Non-incremental TypeScript checking passes on the final product/test source.
- The original nine new regression cases produced five failures and four
  passing controls before the fix. The archived earlier adapter proof remains red.
- Chromium 151.0.7922.34, Windows, headless **development browser route** on
  product commit `7173b585`: single-click + Escape, double-click, and numbered
  Go To for BodyTarget, plus double-click for CellTarget all pass. Each uses
  actual pointer/keyboard input, one-key Undo/Redo, Ctrl+S download, a fresh
  browser context reopening the downloaded DOCX, and another bookmark insertion.
  No editor/React bridge or engine setter is used for browser input or saving.
- An independent offline XML audit of all eight saved/reopened outputs confirms
  one table/nine cells, the original bold control, bookmark names and end IDs.
  The browser oracle separately checks the exact body/cell text and insertion
  position against the source/saved XML. Original PNGs for body and cell were
  visually inspected.

Three earlier browser-driver assumption failures are retained in `.local`:
expecting every Ctrl+S to show Save as (the browser reuses its previous choice),
expecting multi-key typing to be a single Undo capture, and expecting the hidden
textarea input buffer to retain the whole document. These are **not product
failure classifications**. The final driver uses the documented save route,
one actual typed key and the visible Undo/Redo button states.

## Reproduce

```powershell
pnpm exec vitest run src/tekst/zoeken/bladwijzers-tabel-engine.test.ts src/tekst/zoeken/bladwijzers-engine.test.ts src/tekst/zoeken/ganaar.test.ts
pnpm exec tsc --noEmit --incremental false
# With ordinary bundled browser assets prepared:
node scripts/proef-bladwijzers-401-browser.mjs docs/tests/bookmarks-401-20261130/source.docx
node scripts/audit-bladwijzers-401-browser.mjs .local/bookmarks-401-browser docs/tests/bookmarks-401-20261130/source.docx
```

## Limits and cleanup

This proves the bounded fix in the engine adapter and real browser UI. It does
not accept a new native installer. Windows/Linux/macOS native checks on the
future combined fixed candidate remain NOTRUN pending integration's exact
source/package binding and allocation. No old unfixed installer result is
counted as fix acceptance. A browser context is not a native process lifecycle.

Only bundled fonts were available; optional extra fonts/dictionary caches were
absent, spelling disabled. No font-layout claim is made. The browser and owned
Vite server were closed successfully. No native desktop app, user document,
screen recording, Computer Use session or shared process was opened or changed.
`review.json` binds raw results, fixture, scripts and output hashes. All main,
tag and release refs are unchanged; issue #401 remains open for integration.

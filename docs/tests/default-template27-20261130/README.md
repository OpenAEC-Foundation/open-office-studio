# Per-module local default template copies — #27

This implements only the configurable per-module default portion of issue #27. The parent remains open for its other template requirements. Source starts at integration candidate `7d34e682`; no main, release, backend, runtime, CI or native build changes.

Writer, Spreadsheet and Presentation can select an existing bundled template, a template from My templates, or an OOXML file. The preference stores a local snapshot, with a clear explanation that original-file changes require choosing it again. Replacing and clearing affect only the chosen module. New creates an independent, untitled, unsaved document with no source file token/fingerprint. Missing, damaged or unreadable saved preferences show a message and open the built-in blank document. Container/main-XML validation is bounded; this is not full OOXML schema or rendering acceptance.

Supported in this change: DOCX/DOTX, XLSX/XLTX and PPTX/POTX, up to 50 MiB. ODF defaults, live browser file handles, cloud/organisation defaults and a new gallery are outside scope. Existing gallery and personal-template sources are reused.

Product commits, in order:

- `270914a3bfdc3ccaf8e47304e12ae2d0d6f9ac99`: feature, local storage, shared New route, UI, nine locale files and 24 units.
- `fb865e08c36d49b37c519cd1add3caa408337c82`: update default choices when My templates changes.
- `fdcf9055c4fb0821fcc21865fcac259fe993609c`: reject malformed main XML/content types; four extra units.
- `36c2b67824c504127dbfd0db96ad32363721202e`: erased non-null assertion required for whole-project TypeScript. No executable delta: Vite's `transformWithEsbuild` produces exactly the same SHA256 `88f85b3c43e4953e59658719cd3e79dfb785b856820661ab67c3fdcc374b7af4` before/after.

Validation:

- 39 targeted units pass: 28 default-template controls and 11 existing standalone-studio controls. Whole-project `tsc --noEmit` passes on the final source. Nine JSON locale files × 25 keys pass the existing locale checker (23 pre-existing prepared-language warnings).
- The actual Windows headless Chromium / Vite `/` route passes 46 recorded checks. This includes real chooser/keyboard/pointer operation, closing/reopening a persistent browser context, three module preferences, atomic IDB-abort rollback, wrong-module rejection, source-copy identity, actual editing/Undo/Redo/save, opening saved OOXML in a fresh editor, subsequent New, choosing a newly added personal template, replace/clear, and all three visible blank fallbacks. Originals and stored snapshot inventories/hashes stay unchanged after edits/save/fresh editors. Saved DOCX/XLSX/PPTX are independently inspected as XML; Presentation's notes text is joined across real `a:t` runs.
- Suite browser execution was on `fdcf9055`; the final assertion is erased and the executable equivalence above is retained. This is explicit runtime-equivalence reuse, not a claim of byte-identical TypeScript source execution. All three standalone browser shell checks ran on the exact final `36c2b678` source: own-module-only controls, keyboard chooser, independent unsaved New and saved source content. Chromium reports `151.0.7922.34`.
- Existing generated fonts and spelling assets were served read-only for local testing, not downloaded/rebuilt. Spelling source fingerprint `663989181ec0cd4b` matches the existing cache; all six dictionaries match the pinned source manifest. No spelling acceptance is claimed. Main/source working-file versus canonical Git hashes, including CRLF-only differences, are explicit in `proof.json`.

Earlier QA attempts remain FAIL. Retained reports describe: Vite watching its own locked profile file; treating subsequent browser downloads as another Save As dialog; using the hidden engine name box instead of the app's visible name box; a raw-substring oracle missing split Presentation text runs; attempting clean-fallback save without an edit/focus preflight; and missing optional local spelling assets producing JavaScript errors. These are kept separate from the final passing checks. No product bug issue was created for them. Historical reports contain their original harness hashes; only the final executable QA helpers are supplied for replay.

Remaining checks:

- No native Windows/Linux/macOS package or app operation has run for this feature. No hosted production bundle was built/tested. The three native platforms and genuine supported hosted route remain integration work on one fixed candidate.
- The existing base offers Lao in `talen.ts` but omits `lo` from the lazy-loader glob in `i18n/config.ts`. This change provides the Lao JSON as required by repository convention; it does not fix or claim actual Lao loading. No shared loader edit was made.
- Browser fresh-editor results are not native full-app-quit/new-PID evidence. Rendering/fonts, ODF defaults, external live handles and broader template-gallery work remain outside this acceptance.

Replay from the feature worktree with the existing dependencies:

```powershell
node node_modules/vitest/vitest.mjs run src/sjablonen/standaard.test.ts src/studios/studios.test.tsx
node node_modules/typescript/bin/tsc --noEmit
node scripts/controleer-i18n.mjs --ns defaultTemplates
node qa/default-template27/browser.mjs .local/default27/replay
node qa/default-template27/standalone.mjs writer .local/default27/replay-writer
node qa/default-template27/standalone.mjs spreadsheet .local/default27/replay-spreadsheet
node qa/default-template27/standalone.mjs presentation .local/default27/replay-presentation
```

The QA asset helper reads an existing generated asset directory, defaulting to the adjacent Ctrl+Backspace author's public directory. Set `OOS_QA_ASSETS_ROOT` to another already-verified generated public directory if necessary; source/cache and dictionary checks fail closed. No builder or downloader is invoked.

Cleanup: all test browsers and Vite servers closed in their own finally blocks. No native app, screen recording or Computer Use session was started; no other chat's process was touched. Only inactive ignored profiles/cache and raw local receipts remain. Retained synthetic input/output files, screenshots and original reports are inventoried with hashes in `proof.json`.

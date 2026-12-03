# #399 — Presentation word-backward deletion

The bounded fix is product commit `0c2e1c6c8a9b157a0a6070a33c02af0229d987b9`,
based directly on `55f303a170221ff518917cf0129149d9de842b42` / 2026.48.2.
It changes only the pinned Presentation compatibility adapter, its pure word-boundary
helper and focused tests. Writer #398, shell/keybindings, engine/WASM, main and
release artifacts remain untouched. #399 remains OPEN for integration/platform gates.

The original title repro from QA `391009cb4cb13039eb0356d897bc368f1306c1c5`
is retained: Ctrl+Backspace saves `Een mooi woor`. The corrected route saves
`Een mooi `, matching ordinary Windows native-input controls. The installed
`@betteroffice/pptx-react` 0.5.1 chunk retains SHA256
`e3c0950a4c3b1f03dcf8b67fa0cff523c24ce8722812251c97788e842fcbb85d`.

The existing selected-range branch and deleteText/update/queue/Undo machinery stay
in place. Only the collapsed Backspace boundary switches from previous character
to a word/punctuation unit for Ctrl on Windows/Linux or Option on Apple platforms.
Windows Alt+Backspace is not classified as word deletion. Trailing whitespace,
punctuation, Dutch accents, combining marks and emoji use ICU word segmentation,
qualified against the retained 14 real Windows native-input observations. Platform
modifier tests do not constitute macOS/Linux native boundary acceptance.

## Verification

- 19 focused tests PASS: 14 native boundary observations, platform modifiers,
  start/middle boundaries, pinned transform guards and execution of the actual
  transformed SDK dispatcher with a bounded handle adapter. Selection is deleted
  once; read-only/composition refuse; ordinary Backspace still deletes one character.
- Actual Suite browser `/`, Windows-host headless Chromium 151.0.7922.34. Real
  pointer/keyboard input, save/download, independent PPTX slide XML; no engine/DOM
  content setters. The initial focus/type/save/relaunch/reopen/type preflight passed.
- Nine before/after cases cover word, trailing spaces, punctuation, Dutch Unicode,
  combining accent, family emoji, middle, start and selection. Their 20 initial
  successful preflight/matrix checkpoints plus first history deletion remain in
  `browser3/report.json`. That whole run remains FAIL because its driver assumed
  each Ctrl+S would open SaveAs. Later saves can download directly.
- The focused follow-up uses real Ctrl+Shift+S and retains the same product pin.
  Word-delete, Undo, Redo and fresh Chromium-process reopen/type/save all PASS.
  Browser PIDs 24796 and 32900 differ; graceful `browser.close()` completed between
  them. The original workbook bytes return exactly on Undo; Redo restores the same
  saved deletion bytes. This is browser-process evidence, not native full-app quit.
- Five extra checkpoints PASS: actual loaded mixed bold/italic fixture before/after
  deletion, rapid type/delete/delete/type, and ordinary Backspace. Independent XML
  verifies the remaining `Een ` run is bold and `mooi ` remains italic. Saved,
  reopened and formatted PNGs were visually inspected. Existing Arial/Calibri
  font-substitution notices are visible; no new font/layout acceptance is claimed.

Unicode deletion fixtures are constructed as explicit PPTX input files and then
loaded through the real file input. Each source is saved and its exact Unicode
verified before deletion. Playwright's `insertText`/Unicode typing fallback did
not qualify this canvas's key-input route in earlier driver attempts. Those raw
FAIL reports and outputs remain under `browser` and `browser2`; they are not
classified as word-deletion product failures. Later whole-run failures have not
been rewritten green or used as native passes.

Run `python qa/issue399/audit.py` for the independent offline XML/hash audit.
`proof.json` binds the retained files and successful subset reuse. Exact executed
follow-up scripts are kept with their raw reports. The browser harness is
`qa/issue399/browser.mjs`; `qa/issue399/serve.mjs` starts only a private local Vite
server and reuses already present dependencies/assets. No downloads or appbuild.

## Remaining acceptance and cleanup

Actual Windows WebView2, Linux native/browser host, macOS Option+Backspace,
standalone package identity, worker/collaborative route, full native normal quit
and real native fresh-process reopening remain OPEN on one integration candidate.
Read-only/composition isolation currently has dispatcher-level evidence, not a
new browser read-only document acceptance test. No complete presentation-format,
layout or Unicode-caret-navigation claim is made.

All owned headless browsers closed through Playwright; the private Vite server is
stopped before handoff. No user GUI, Computer Use client or screen recording was
started, so there is no capture client to dispose. No shared processes were stopped.

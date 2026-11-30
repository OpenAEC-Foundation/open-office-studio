# Ctrl+Backspace intake, 30 November 2026

Source: 55f303a170221ff518917cf0129149d9de842b42 (2026.48.2).
Owner: ctrl_backspace_20261130; Writer fix only, issue #398.
Presentation independent defect: #399; no Presentation patch by this owner.

Actual Windows-host headless Chromium 151.0.7922.34, supported Suite browser route.
Real pointer/keyboard input; independent saved DOCX/PPTX XML. No DOM/engine content setters.
No native WebView2/Linux/macOS acceptance. Standalone package identity remains open.

Writer preflight: typed `Een mooi woord`, SaveAs/download, fresh-page reopen, type `!`, SaveAs → `Een mooi woord!`.
This `!` preflight is separate from the failing case.
Actual failing baseline reopens the saved `Een mooi woord`, Control+End (offset14, no selection), Control+Backspace, SaveAs → `Een mooi woor`, expected `Een mooi `.
Presentation title: real double click on title, Home/ShiftEnd/type baseline then CtrlBackspace, saved slide XML → `Een mooi woor`.

Ordinary native input on the same browser gives `Een mooi ` (offset9). The native-boundaries.json records actual Windows browser control behavior for spaces, punctuation, Dutch Unicode, combining marks and emoji; it is not a macOS contract.

control-matrix.json retains initial raw observations. It must NOT be interpreted as a whole-module pass: Spreadsheet formula input and Notition block/title field passed this exact word case. Email contenteditable deleted the word and normalized its trailing space to NBSP; initial strict string comparator flags that false, not a confirmed word deletion defect. Speaker notes deleted the word plus its preceding space via their existing custom beforeinput regex; this is a separate boundary observation, not a newly qualified bug. Spreadsheet in-cell editor/Database routes and standalone variants need final coverage entries.

Active external SDK causes are separate: Writer index.mjs YrsInput keydown always calls character-delete regardless of Ctrl/Alt; Presentation chunk-MCMFIO5A.js applyKey computes previousTextIndex. Writer's queue, batching, held replay and selection machinery must be preserved in any correction. No global shortcut workaround.

Duplicate searches inspected open AND closed title/body results for Backspace, Ctrl+Backspace, delete word, word deletion and word backward; no prior matching bug. #398/#399 created with module/bug/ui labels.

The local Vite harness uses an ignored node_modules junction and a private server port. Its allow-list addition is test configuration only. Asset preparation initially could not build spelling (missing local Rust target); existing spelling bytes from the existing integration worktree were reused. That preparation failure is not a product failure.

## Writer correction: source commit 142a1568

The correction carries the word flag through the existing held/replay/delete-batch queue. Word and character batches remain distinct. It bypasses the character-only resident fast path for word deletion, then applies a range deletion at the actual queued logical caret. Existing delete-selected-first and table-boundary handling stay in place. Forward deletion and general shortcuts are not changed.

Verified: 18 targeted unit cases PASS (including execution of the actual transformed SDK batching and held-replay callbacks); TypeScript noEmit PASS; 18 actual browser checks PASS, each persisted result checked independently in DOCX XML. Cases include body and table text, spaces/punctuation, Dutch text, combining marks and an emoji family, middle caret, partial selection, beginning of text, rapid repeated and mixed word/character keys, Undo/Redo, fresh-page reopening and subsequent input, ordinary SaveAs-field word deletion, and document isolation while that dialog has focus.

Unicode Writer fixtures are loaded from generated UTF-8 DOCX bytes; no unreliable Unicode keyboard.type setup is used. Native control boundary tests record their actual input value/caret before deletion. Fresh-page reopening is not a native application full quit/new PID.

The fixed source files and exact local/Git hashes are in fixed-writer-review.json. The existing compatibility file has only CRLF normalization differences between executed worktree and canonical Git; the three new files are byte equal. This remains a development-browser test, not a signed package receipt.

## App/focus matrix

| Route | Actual controlled result | Limit |
|---|---|---|
| Suite / Writer document | Original deletes character (#398); fixed route passes 18 cases | Native/standalone package tests open |
| Presentation slide title | Original deletes character (#399), independently saved PPTX | Different cause/owner; no Presentation patch here |
| Spreadsheet formula input | Deletes preceding word, exact space retained | One bounded phrase |
| Spreadsheet in-cell editor | Deletes preceding word, exact space retained | One bounded phrase |
| Notition block textarea and page title | Deletes preceding word, exact space retained | Markdown is source-audited, not separately operated |
| Email subject | Deletes preceding word, exact space retained | No message sent |
| Email compose body | Deletes word; native contenteditable converts trailing space to NBSP | Raw strict-space comparator false is not a word-deletion bug |
| Database table cell and search input | Deletes preceding word, exact space retained | Example database only; SQL textarea source-audited |
| Presentation speaker notes | Deletes word plus preceding space | Existing custom regex; separate unqualified boundary observation |
| Writer SaveAs input | Native word deletion passes; document unchanged | Browser dialog only |

All actual operation above is Windows-host headless Chromium in the Suite browser route. Shared component source is used by standalone apps, but no standalone package/browser build identity is claimed. Native Windows/Linux/macOS (including real Option+Backspace), browser platform comparison and fixed integration-candidate combination tests remain OPEN. Issue #398 remains OPEN pending those acceptance gates; no main/release changes.

The initial verification driver attempted Uint8Array instead of Playwright's Buffer upload and assumed every later save reopened SaveAs. Both driver errors were corrected; the successful final report uses real saves/downloads. Their incomplete results are not product failures or accepted runs. Two Database intake pages were reloaded by Vite dependency optimization; the final real table/search checks use the stable route.

Finalized harness browsers closed in finally blocks. Both private Vite sessions stopped; all compiler/test calls exited. No local user app, native host, CI run, Computer Use session or recording was started. No shared process was touched.

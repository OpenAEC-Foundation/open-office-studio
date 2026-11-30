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

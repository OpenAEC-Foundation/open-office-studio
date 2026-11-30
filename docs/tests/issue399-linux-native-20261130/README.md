# #399: native Linux WebKit word-boundary follow-up

Product proposal: `2399716c6a28090be07cbf0767738307661fca2e`, directly from
C2 `fe4796f778524115e3769fcb88059b0588684d52`. Only the Presentation helper
and its two test files change. Writer, upstream SDK patcher/queue, global keys,
worker routes and the previously delivered joint-browser administration are
untouched. No issue was opened or closed; #399 remains pending native validation.

The retained nine real ordinary-textarea references came from run46413205060
on installed C2 with WebKitGTK2.50.4. `woord!!!` and `Hoi 👩‍👩‍👧‍👦` both became
empty in that native control, whereas C2's word helper retained a prefix. The
original native failures remain historical failures, not relabelled as passed.
`references.sealed.json` is retained byte-identically (SHA `e1d16086…`).

The independently read [WebKitGTK2.50.4 TextBoundaries.cpp](https://raw.githubusercontent.com/WebKit/WebKit/webkitgtk-2.50.4/Source/WebCore/platform/text/TextBoundaries.cpp)
backward branch, lines74–83, moves over ICU boundaries until an alphanumeric
UTF-16 start codeunit is reached. The helper therefore uses letter/decimal-digit
start classification, rather than treating every `isWordLike` segment as that
boundary. This source-derived policy is enabled only for native Tauri, Linux
platform and AppleWebKit user agent, with explicit Chromium/Chrome/Edge/Firefox
exclusions. All other contexts retain the old boundary logic. No upstream code
was copied; no local SHA or tag-commit receipt is invented for that web read.

## What actually passed

- 42 unit tests, including the original19 controls/dispatcher tests. New controls
cover eight sealed caret cases, nine excluded/default runtime contexts, valid
UTF-16/grapheme carets, source-derived underscore/digit/letter boundaries, and
the real transformed SDK dispatcher with a bounded plain-story adapter.
- The ninth sealed case, a selection, is covered by actual dispatcher replay,
along with forward/reverse selection, start, read-only, composition, ordinary
Backspace and Ctrl+Alt isolation. No selection/queue code is changed.
- The nine actual sealed vectors replay through that pinned SDK dispatcher:
baseline7PASS/2FAIL; patched9PASS/0FAIL. This uses story/snapshot adapters, not
a new full engine, browser or native test. SDK SHA is unchanged `e3c0950a…`.
- The full repository TypeScript check passed on the same exact source/test
bytes. Its raw output and frozen unit run are retained; working/canonical Git
bytes and emitted JS are bound in proof.

An initial sealing assertion rejected CRLF working copies versus canonical Git
bytes. The initial replay/binding metadata is preserved. Only those own working
copies were restored to the **same product commit's exact bytes**, then the
targeted unit/replay/type checks were run on that exact representation. There
was no product change, native failure reclassification or acceptance relaxation.

Replay: `node qa/issue399-linux-native/replay.mjs` with existing pinned project
dependencies. It reads canonical Git blobs and the unchanged retained seal;
it starts no browser and sends no input to any app. Additional underscore,
supplementary-letter and decimal-digit expectations are **source-derived unit
contracts**, not extra native observations.

## Required next evidence

The old seal did **not** record actual user agent. Before any C3 word deletion,
the real package test must record userAgent, navigator.platform and Tauri
presence, and verify that the intended gate is active. Native acceptance stays
open until the new pinned package passes actual input, history, independent PPTX
XML, normal exit and fresh-PID reopening. Relevant Windows/Linux/macOS/browser
checks belong to the common integration pin; old valid Windows results are
preserved, not mislabelled as tests of this new product commit. Speaker notes,
workers, arbitrary malformed mid-surrogate positions and full Unicode/format
coverage remain outside this bounded proof.

No new app build, CI job, native/browser run, package download, main/tag/release
write or screen recording occurred. Owned unit/typecheck commands completed;
no GUI, Computer Use client, capture, server or shared process was started or
terminated. Only the own ignored dependency junction and inactive QA scratch
remain locally.

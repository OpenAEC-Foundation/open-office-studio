# #366: current source, preserved evidence and missing reproduction input

**OPEN; no independently reproduced user failure and no product patch.**
This is a read-only follow-up at application source
`55f303a170221ff518917cf0129149d9de842b42` (2026.48.2), compared with the
two-minute-idle source `794ac2fc803d5e537331e16e843cfca544e3c527` and P5
`b696ab86bd1c128729a079b68c0082e6df3d36a5`. The new branch contains only
this independent QA/report scope. No main, runtime pin, tag or release changes.

## What remains valid

`source-reuse-audit.json` records raw Git-blob SHA256 values and the exact
source tree. The complete `TekstStatus` component is byte-identical between
794ac2fc and 55f303a1. It obtains the current `api()` ref on each 500ms tick,
reads `getCurrentPage()` and `getTotalPages()`, updates changed React state,
then publishes through the external status store. That store is unchanged.
The Writer branch of the visible status bar is also identical (excluding its
trailing whitespace). The `tekst: () => docx.current` API getter remains.

Dependency and dev-dependency versions, the complete pnpm lock, and both
vendored Writer WASM blobs are unchanged. This is source/lock/blob equality,
not a fresh installed-dependency or native-package verification. The pinned
engine's previously preserved contract says `getTotalPages()` can be
provisional; no new claim that it proves final pagination is made.

All **29 original retained files** from the two earlier proof commits were
read directly from immutable Git objects and checked against their proof
sizes/hashes. All five gzip JSON reports were decompressed and parsed; where
the earlier proof specifies uncompressed hashes/sizes, those were checked too.
The audit records every file and both proof hashes. No screenshots or app were
newly opened, no old report rewritten and no functional result rerun.

- `37ec6d04bbf9c21442a5c555605f5c132c3954cb`: P5 synthetic Windows-hosted
  headless Chromium/Vite `/`, three real doubles `3→6→11→21`, five-second
  observations, Undo/Redo and saved XML/fresh-context reopen. NOT REPRODUCED.
- `46e2bc066012a0988c734cdcf4d3381a1a4452a7`: source 794ac2fc, same synthetic
  pattern, passive observations of 121,896 / 120,046 / 120,526ms after paste;
  exact 153 paragraphs / 8,640 words / 56,640 characters, Undo/Redo and saved
  XML/fresh-context reopen. NOT REPRODUCED. Initial transient mismatches remain
  in the raw evidence; none persisted after five seconds in this case.

These remain historical browser results at their original points. They neither
disprove the user's Windows/I3 observation nor establish current native,
Linux/macOS, hosted `/office/` or release-package acceptance.

## Relevant changes and decision

The enclosing editor now supports optional host co-editing, uses an own
Navigator instead of the engine outline and has font-discovery/CSS-load wait
limits. These can change opening, layout or viewport conditions and prevent
whole-application acceptance being transferred from old proofs. No causal
connection with #366 is established. With no host co-editing, the new hook
starts in the ordinary standalone state. Writer's actual counter chain has
not changed, and polling was already present; a blind extra refresh timer has
no evidential basis.

No specific new failing case follows from these source changes. Repeating the
same six-minute synthetic case would not supply the missing original input.
No browser/native run, build, CI, download or speculative product patch is
requested or started by this follow-up.

## Minimum useful user input

1. The original starting document or its accessible absolute local path. A
   shareable sanitized copy must preserve sections, page settings, styles,
   fonts and layout-bearing objects. If unavailable, give exact document
   creation and formatting steps.
2. Starting page count and exact doubling rounds, including whether each round
   copies the new full document, the actual end-navigation key, any Enter
   before pasting and the paste mode used.
3. How the expected 15 pages was established, and the point at which the counter
   stayed at 10 of 10. A visible final page/print-preview witness or existing
   saved before/after file is useful; 15 remains an unverified expectation.

Installed executable/version, Suite versus Writer, view/zoom/Navigator and font
availability are additional native environment details. The document plus
sequence are the primary blocker. `issue-snapshot.json` preserves the current
OPEN description, no assignee and no comments, as read on 30 November.

On a concrete fixture, freeze all source/package/input hashes, first verify
driver focus/save/normal-exit/new-process behavior, then measure the exact
sequence and two-minute idle while separately observing layout/partial state,
ref and published counter. Do not force layout during idle. Confirm final
content and an independent page-layout witness; only then investigate a causal
fix and coordinate platforms on the same pin. Missing checks remain open.

## Replay and cleanup

`node qa/issue366-followup/audit.mjs` performs only Git/hash/gzip/JSON checks and
rewrites the deterministic local audit. It requires the two retained proof
commits in the object database. No dependency install is required.

No app, browser, server, native host, CI job, GUI/capture or Computer Use session
was started in this scope. Every own CLI call completed; no shared process was
touched. Issue #366 remains open, with its user report and original evidence
unchanged.

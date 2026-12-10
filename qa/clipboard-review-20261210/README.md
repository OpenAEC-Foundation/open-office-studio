# Clipboard source/regression review — 10 December 2026

**One open source finding.** The current Writer plain-paste intent remains set
for1.5seconds and also marks a subsequent ordinary paste as plain. No product
change or native/browser acceptance was performed by this review owner.

Frozen application/main: ba7df995831e25f3cce9d7881062e13718dbddc3 /
treea7c901fc4462c70667e40012f157b606eccea3c0 /2026.50.1, identical tree to PR432
head7fa6bc1b634994b7d73bc1e05f9b7ce86f2d6c9d. Fresh isolated worktree/branch
codex/clipboard-review-20261210; older C2 bookmark/footnote branches untouched.
Current origin/main was fetched and confirmed. Latest AGENTS.md and PR424/425/431
and issue20 descriptions were read. Root9635 is sole integrator; the designated
adviser is sole local Windows GUI/clipboard/cross-application/performance owner.

## Finding P2 — ordinary paste inherits a previous plain-paste command

`src/tekst/bewerken/TekstBewerken.tsx:503` records Ctrl+Shift+V time; line526
considers every paste within1500ms plain, with no reset on consumption or a
subsequent ordinary Ctrl+V. The flag suppresses image/table handling at528/543
and automatic source formatting at600. A user who immediately follows a plain
paste with a normal rich paste therefore keeps the wrong intent.

The isolated review reproducer compiles and invokes the **actual** production
effect callback from its TypeScript AST. Its source is compared to the frozen
Git file; the timer condition is not copied into a substitute implementation.
Only event, clock, editor and post-paste boundaries are simulated. No live
Clipboard, DOM/window, browser, native host or GUI is opened. The post-paste
callback receives `[true,true]` for plain paste at10000ms followed by ordinary
paste at10200ms, where `[true,false]` is expected. This is a genuine RED assertion.
The identical control after11601ms passes with `[true,false]`.

Git blame attributes503/526 to5c80ccaa (28October2026). This **predates PR424/425**;
it is not claimed as a regression introduced by either. Live Windows behavior
and resulting saved-file formatting are still NOT_RUN by this owner. The
adviser case, if still absent, is precisely: rich HTML clipboard -> Ctrl+Shift+V
-> ordinary Ctrl+V within1.5s, then independently compare saved DOCX formatting;
the second paste must again preserve rich formatting/table intent. Root has
the source finding and controls; no live issue or PR comment was posted here.
Issue20 remains the broad clipboard acceptance work. Open/closed searches also
read196 (comment reply targeting) and209 (even header); their causes/scopes are
distinct. No claim is made that every historical clipboard report was audited.

The review-only `.repro.ts` is deliberately outside the default test filename
pattern. Its explicit configuration targets only that RED reproducer. No root
test configuration, skip or acceptance criterion is changed. The actual failure
is retained verbatim in plain-paste-red.json, not marked as a passed regression.

## Completed bounded review and positive tests

- PR424 Writer HTML enrichment: fills only missing HTML, preserves engine HTML,
  and emits it only if selected session text matches the copied text. Existing
  parser checks cover HTML-before-RTF, both RTF MIME names, RTF-only plain-text
  recovery, differing plain/HTML content and formatting/alignment projection.
  New real-Yrs controls check partial direct formatting and resolved bold from
  a named paragraph style. Both pass; broad format/semantic-atom fidelity is
  not claimed.
- PR425 cut helper:10 new guards execute the real helper with simulated event
  boundaries. Deletion follows acknowledged plain/HTML copy; failed exec,
  unhandled/empty/wrong-target/no copy event preserve the selection. Missing
  editor and exception paths release the listener without hiding errors.
  Actual clipboard write/OS fallback/keyboard native cut remains adviser scope.
- Existing text adapter tests cover native-first reads/writes, absent browser
  APIs, rejected/synchronous errors, fresh/empty clipboard and refusal to borrow
  stale browser contents after native failure. The actual delivered plugin
  command names are checked with mocked IPC; this is not live native IPC proof.
- Presentation write wrapper fallback/cleanup, RTF/HTML/plain parsers and image
  MIME precedence are covered by existing targeted tests. Existing production
  script424/425 includes successful real Writer cut/Undo and cross-module saved
  XLSX/PPTX, but its single plain-paste-per-page case does not cover the finding's
  rapid two-command sequence. Its reported Linux/browser results were read,
  never relabelled as independently rerun.
- Only relevant431 clipboard delta was reviewed: longest TSV row determines
  width, transpose retains its missing entries, target dimensions are validated
  before transposition and absent cells are left untouched. Existing real-engine
  worksheet/cut/range tests pass. No unrelated bulk-grid/root,400 or403 claims.

## Actual checks and boundaries

Offline frozen-lock install:298 cached packages,0 downloads, scripts ignored.
Qualified Node/lock/package/source hashes and package versions are in review.json.
Twelve targeted positive test files: **108 PASS /0 FAIL /0 SKIP**, exit0. This
includes12 new positive guards (10cut +2real rich-copy). Isolated production
callback file: **1 FAIL +1 passing control**, exit1. Positive test commit:
21964a4e100827b2e3a3683ee8a398fbd43c38e1; application source remains ba7df995.
Raw final JSON reports are retained. The first draft of the new real-copy test
had a test-only cleanup typo; it was corrected to YrsSession.destroy and rerun,
not classified as a product defect.

Commands:

```
pnpm exec vitest run src/klembord.test.ts src/klembord-schrijven.test.ts src/klembord-ipc.test.ts src/klembordBeelden.test.ts src/tekst/bewerken/plakopties.test.ts src/tekst/bewerken/knippen.test.ts src/tekst/bewerken/kopieerTekst-engine.test.ts src/rekenblad/klembord-maten.test.ts src/rekenblad/klembord-tabelgrens.test.ts src/rekenblad/knippen.test.ts src/presentatie/klembord.test.ts src/presentatie/plakkenTekst.test.ts --configLoader runner
pnpm exec vitest run --config qa/clipboard-review-20261210/vitest.config.mjs --configLoader runner
```

The second command is expected to report the unresolved finding as RED. No
product fix, build, full suite, native/browser execution, system clipboard,
capture, benchmark, package download, CI dispatch, main/tag/publication or
issue/PR write was performed. Windows unit results do not prove Linux/macOS or
actual cross-application behavior. No capture/session was started to clean up.

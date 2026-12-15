## Scope

Preserve the existing document Undo history when applying an already existing
layout to **exactly one existing slide**, with placeholder reset switched off.
This improves the documented package-reload behavior of the existing design
tools; it is not a newly reproduced regression or a new layout-selection feature.
Refs #77. The broader master/layout editor remains open.

## Current and expected behavior

On source `e482327ef97da7eded8a8ae98698a02f729b9abe` (2026.50.2), the Layouts
dialog calls `pasLayoutToe` and `herlaad.vervang`. The `Herladen` contract and
the dialog explicitly warn that this replacement clears earlier Undo history.

Expected: for the bounded one-slide/no-reset operation, use one supported
public SDK layout operation in the current document session, with a separate
Undo step. Undo must restore the previous layout, then still undo a preceding
title edit. Redo, save and fresh reopening must preserve both edits correctly.
Applying the same layout must be a true no-op.

## Evidence and limits

Actual public Node/WASM0.5.1 controls confirm that `setSlideLayout` on one
existing slide supports exact package Undo/Redo/save/fresh-engine reopen; an
invalid layout refuses without modifying the document. The actual UI behavior
is currently source-qualified, not independently tested in a browser/native app.
Existing layout assignment was delivered by PR #233. The separate proposal to
edit layout-placeholder geometry is not ready because no public layout geometry
mutation target is available; this issue does not implement that proposal.

## Acceptance criteria

- [ ] One actual existing target slide, reset off, changes through exactly one
  public SDK layout mutation, without replacing/reloading the document.
- [ ] A preceding real title edit survives: layout→Undo→Undo→Redo→Redo, then
  save and fresh reopen, preserving layout relationship, title, source IDs,
  placeholders, authored geometry, unrelated XML/relationships and unknown parts.
- [ ] Same-layout no-op creates no edit/history entry. Invalid/stale/missing
  targets, read-only and busy states refuse before mutation. SDK errors are
  terminal, with no reload fallback or replay.
- [ ] Multi-slide operations and placeholder-reset-on retain the existing
  separate reload behavior and its warning. They are not certified atomic.
- [ ] Focused production-code regressions, TypeScript, actual supported browser
  routes and Windows/Linux/macOS results are recorded at one fixed code point;
  missing native/platform checks stay explicit.

## Coordination and duplicate check

The integration coordinator assigned one author to this bounded improvement.
Branch `codex/presentation-layout-history-20261215` claims
`src/presentatie/DiaOntwerp.tsx`, `src/presentatie/ontwerp.ts` and focused tests;
only necessary presentation translations/styles or a small disabled UI proof
entry may be added after coordination. No competing author or release action.

Open and closed layout/Undo/history searches and presentation-layout descriptions
were read. Parent #77, PR #233, related #78/#87 and separate #33/#76/#86/#375 do
not define this one-slide history-preservation enhancement. No matching standalone
duplicate was found. No parent closure, priority or assignment reorganization.

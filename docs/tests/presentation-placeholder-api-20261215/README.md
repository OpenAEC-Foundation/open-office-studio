# Layout-placeholder editing: public API dependency

**DEPENDENCY_NOT_READY** for existing title/body layout-placeholder geometry
editing with transactional Undo/Redo at APP
`e482327ef97da7eded8a8ae98698a02f729b9abe`, tree
`1b617b6628191e19e6628a1b46ac9f809aafb502`, version2026.50.2.
No product changes or issue were created. The integration coordinator explicitly
stopped registration/implementation after this API gate. Parent [#77](https://github.com/OpenAEC-Foundation/open-office-studio/issues/77)
remains open; this does not certify its master-editor acceptance criteria.

The scoped plan was to move/resize one existing title/body placeholder in one
layout, let two linked slides inherit it, preserve an explicit slide override,
and retain IDs/type/index/content/unrelated parts through Undo/Redo/save/reopen.
The current public0.5.1 mutation surface cannot address that layout object.

## Actual targeted public SDK controls

`probe.mjs` uses the real installed public `@betteroffice/pptx`0.5.1 module and
WASM, with the unchanged repository `docs/voorbeelden/Ontwerpvisie.pptx`.
The fixture's public `layouts()` lists `ppt/slideLayouts/slideLayout1.xml`
and its existing `ctrTitle` placeholder ID2. Both attempted public routes reject
that exact target:

- `applyEdits({history:'separate', steps:[{op:'setShapeRect', ...}]})` returns
  `missing-target`: the layout ID is not a slide.
- `setShapeRect(layout.id, placeholder.id, rect)` throws the same missing-slide
  error. No private generated wrapper or raw mutation is used.

The saved package before/after is byte-identical; every package member and the
layout XML are unchanged. `canUndo()` is false; Undo produces no changed saved
part. A fresh engine reopens the unchanged layout definitions and saves the
same package parts. Thus a reload/package rewrite must not be presented as a
working undoable layout-placeholder feature. Public types qualify geometry
targets as top-level shapes owned by slides, not layouts or masters.

## Bounded alternative, for the coordinator's decision only

Existing layout assignment is already delivered by [#233](https://github.com/OpenAEC-Foundation/open-office-studio/pull/233).
It is **not** proposed as a newly missing feature. The app's current
`DiaOntwerp.tsx` layouts Apply path calls `pasLayoutToe`, then
`herlaad.vervang`. The `Herladen` contract explicitly states that replacement
discards the engine Undo history; the dialog warns about that reload. Retaining
history for the ordinary existing-layout action could be a separate bounded
improvement, rather than a substitute for geometry editing.

Real controls show:

1. Public `setSlideLayout` changes one current slide to another existing layout;
   only that slide's relationship part changes. Genuine Undo restores every
   package part, Redo restores the applied package, and fresh-engine save/reopen
   retains the selected layout and exact package parts. IDs, content and
   authored geometry remain unchanged in this fixture.
2. An invalid layout throws without modifying the saved package or removing
   the preceding history entry.
3. Two valid public calls in manual capture mode group into one actual
   Undo/Redo affecting both slides, but emit **two update events**. This is not
   an atomic edit batch.
4. A counterexample calls a valid first slide then a missing second slide. The
   second call throws while the first edit remains applied. Therefore a naive
   loop is unsafe; any future range/all path needs explicit preflight and
   separately qualified rollback, or the improvement must remain one-slide
   only. No such product policy or helper was implemented here.

`result.json` retains the exact observations, identities, histories, changed
parts and limitations. `initial-refusal.json` preserves the first genuine
refusal observation. An initial alternative exploration mistakenly read the
nonexistent `layoutId` property and failed its assertion; the final probe uses
the public `layoutPartPath`, checks it explicitly and does not borrow that
unqualified exploration as a fresh-reopen pass.

## Provenance and limits

Open and closed searches for placeholder/plaatshouder/layout/master terms were
performed. Parent77 and related78/87/233 plus33/375/373/4 descriptions were
read; no matching independent geometry issue was found. Other open PRs116/317
are separate. The exact searches and source hashes are in
`source-and-dupes.json`.

Only targeted in-memory Node/WASM controls ran on Windows. Dependency setup
was offline, 298 cached packages and zero downloads. No browser, native UI,
rendering, Linux/macOS execution, app build, CI, host, GUI/capture, private SDK
mutation, product/vendor/lock edit, issue, PR, main or release action occurred.
The source/history dependency is a concrete blocker; it does not authorize SDK
or Rust work. The coordinator chooses any replacement task explicitly.

To reproduce from the fixed app/dependencies, run the retained probe manually
from the repository root; it writes only its private `.local` receipt:

```text
node docs/tests/presentation-placeholder-api-20261215/probe.mjs
```

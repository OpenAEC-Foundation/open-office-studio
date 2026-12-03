# Integration intake — 30 November 2026

This is a historical QA/documentation intake on `codex/integratie-2026-11-16`.
The branch was fast-forwarded from `727903cc7add7591444881cbe87620c9f8b78260`
to current main `55f303a170221ff518917cf0129149d9de842b42`, application tree
`229acc7e2df25daa42396ffc53ed12774b18b4b9`, version **2026.48.2**.
Main, tags and published releases were not changed by this intake.

## Included

- The complete 2026.48.1 changelog and the dated 24 November coordination handoff.
- 34 completed format-source QA deliveries: 608 selected documentation/replay files.
- Historical page-counter reproduction evidence and the 30 November source/gap review.
- The bounded private Linux #381 proof, preserving all earlier failures, and its proposed production-integration plan.
- Two #375 partial-review/retained-host planning documents, without its operational workflow or test modifications.
- The #388 review: the fix is already in main through PR #391; five focused engine tests passed on application pin 55f303a1.

`source-intake.json` records all 43 source snapshots and 848 imported files with
their exact original Git blob and mode. The files were copied selectively, without
merging source branches or changing their verdicts. Historical full-acceptance
false, strict failures, source gaps and platform limitations remain authoritative.
The old handoff's stop time, release and main states are historical context, not
new instructions. Upstream retained patch whitespace and raw Windows CRLF bytes
are preserved; the narrow `.gitattributes` rule covers literal upstream patches.

## Application identity and validation

The application, dependencies, assets, runtime manifest and workflows are exactly
those of application pin **55f303a1**. This intake introduces no application fix.
The previously merged #382 and #388 fixes are inherited from main, not applied
again. A package built at 55f303a1 is identified as that application pin, never as
a package built from this later documentation commit.

Validation: 848 imported Git blobs/modes matched their released source snapshots;
404 JSON files parsed; 123 Python files passed AST parsing; 36 JavaScript modules
passed syntax checking. The intake verifier
checks both source preservation and the complete application-diff allowlist.
Whitespace checking permits preserved CRLF line endings and literal upstream
patch contexts. No historical runtime route was rerun merely to copy its evidence.

No new native acceptance is claimed for this documentation commit. Existing
55f303a1 platform build evidence remains distinct from actual native operation.
A separate Windows #388 edit/Undo/Redo/save/normal-exit/new-process trial was
started on its existing 55f303a1 package (run `46383040594`); it completed with a
failure and its precise diagnostic/evidence review is separate from this intake.
No new native pass is claimed. No new app build is necessary for these unchanged
application bytes. Missing native/browser functional coverage remains open.

## Excluded and remaining

- #381 production component integration, official runtime pin and remaining platform acceptance: owner 9d3b. The private Linux proof is bounded and is not a production release.
- #375 startup differential and colour-fix acceptance: owner 0c73. Four arms of the cancelled witness were not run. A qualified persistent host/checkpoint allocation is still required.
- #366: no reproduced counter fault or refresh patch. The original document or exact creation/formatting and duplication sequence are still needed from the user.
- Mac save research: owner 6f92. Producer 27cc1c2a/source c5138fb4 remain separate. Today's one build attempt `46380745085` failed in a preparatory cleanup test before app compilation; no native save trial ran. A changed QA producer requires concrete review and a separately authorized new attempt.
- Feedback #397 and word deletion #398 (Writer) / #399 (Presentation): active independent development branches, reserved for a later reviewed product intake.
- Bookmark native-offset investigation and unresolved format/source fidelity remain separate; historical QA completion is not full format acceptance.

There is no main-merge or publication authorization in this intake. New findings
and deliveries after this freeze belong to the next intake round.

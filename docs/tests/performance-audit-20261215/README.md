# Writer Navigator heading lookup — issue #447

## Scope and implementation

The F5 Navigator calls `kopBijAlinea` when following selection, keyup, mouseup
and delayed scroll updates. At baseline
`e482327ef97da7eded8a8ae98698a02f729b9abe` (2026.50.2), each call obtains
`session.paragraphs("body")`, although it only needs paragraph identity/order.
The cost applies while the Navigator is open, not to every Writer session.

Product commit `f8687bf94a09c60413b452e642af52d51a36728a` changes that one
read to `paragraphSpans("body")`. The order map and heading selection algorithm
remain the same. Each call reads fresh native metadata: there is no version
cache, timer, retained document, heading cache or changed event registration.
Text edits, paragraph insertion/deletion, remote updates, Undo/Redo, changed
heading lists and replacing the session do not require cache invalidation.
The Navigator's 800 ms collection poll is a separate, unchanged route.

## Reproduce the isolated comparison

Use the frozen dependencies from `pnpm-lock.yaml`; the local verification
installation reused 298 cached packages and downloaded none. No app build is
needed. Run from the repository root:

```powershell
node docs/tests/performance-audit-20261215/probe.mjs
```

The probe pins the baseline and product commits, checks the working lookup
against the candidate, and checks the actual vendor edit-WASM against the
baseline Git object. It extracts the **exact named production function** from
each source using TypeScript's AST. A small ref adapter supplies the actual
Yrs session; it does not simulate paragraph reads. The current production
`vendor/tekstengine/docx_edit_bg.wasm` is explicitly compiled and loaded with
SDK 0.5.1. No browser, test host, capture or user document is involved.

Two fixed one-story DOCX inputs contain 600 and 3,000 synthetic paragraphs;
every hundredth paragraph ID is supplied as a heading. Both functions use
the same native session, final target and heading list. Each timed phase has
30 lookups after three untimed warmups. The order is A–B–B–A per fixture.
Native paragraph/span call counts and returned record counts are retained
alongside every timing sample. Each answer must match, the ID order must
match the original full reader for these fixtures, and the session version
must remain unchanged. The fixed-date fixtures and original discovery
measurements are preserved; their exploratory timings are not pooled with
the controlled comparison.

## Controlled result

The final A–B–B–A run used an independent frozen install. Times below are
milliseconds **per isolated lookup**, not keystroke or application timings.
All 240 timed answers matched and all session versions remained unchanged.

| Paragraphs | A1 p50 / p95 | B1 p50 / p95 | B2 p50 / p95 | A2 p50 / p95 |
| ---: | ---: | ---: | ---: | ---: |
| 600 | 17.19 / 39.88 | 2.52 / 4.57 | 2.44 / 3.19 | 17.15 / 21.26 |
| 3,000 | 85.82 / 108.62 | 12.75 / 15.32 | 14.50 / 17.35 | 86.20 / 118.64 |

Each A phase made 30 full-paragraph calls and returned 18,000 or 90,000
text-bearing records. Each B phase made **zero** full-paragraph calls and
30 fresh span calls instead, returning the same count of compact metadata
records. The remaining metadata scan is measurable; this does not establish
that every UI update fits a 16.7 ms frame budget.

All raw timing values are in [comparison-result.json](comparison-result.json),
with fixed fixture hashes, function hashes, edit-WASM hash, SDK entry hashes,
baseline and candidate commits. [initial-result.json](initial-result.json)
and [baseline-result.json](baseline-result.json) preserve the earlier discovery
runs, which used an older external dependency installation in separate runs.
Shared-host load was not controlled; the cause of timing differences between
the discovery and final controls was not measured. They are not a controlled
comparison with the candidate.
Only private absolute dependency paths are omitted from committed reports;
this redaction and the hashes of original local reports are recorded.

This compares a single lookup, not whole-app responsiveness. CPU throttling,
memory pressure and physical low-end hardware were not measured. The
Navigator still performs an O(number of paragraphs) metadata read and map
construction. No general FPS, memory-saving or typing-latency guarantee is
inferred from a lower isolated runtime.

## Regression and platform boundary

The six new real-engine regression cases compare results with the previous
full-paragraph route and require zero `paragraphs()` calls in the candidate.
They cover ordinary/missing targets, changed and reordered heading lists,
tables, Unicode, text edits, split/delete, Undo/Redo, a shared ref changing
sessions, actual peer updates and tracked deletion/splitting. Each lookup
must use a fresh span read and preserve the session version. Together with
the six existing Navigator model tests, the targeted suite has 12 cases.

```powershell
pnpm exec vitest run --configLoader runner src/tekst/navigator/koppositie-engine.test.ts src/tekst/navigator/navigator.test.ts --maxWorkers 1 --testTimeout 30000 --hookTimeout 30000
pnpm exec tsc --noEmit --incremental false
```

Local runs used an ignored config extending the normal repository config,
with only a private `.local` Vite cache directory and test cache disabled.
The initial reused, older dependency installation could run these targeted
cases but could not qualify full TypeScript (missing current PPTX exports,
xmldom and mathjax). It was preserved without modifying the shared target;
final checks use an independent frozen/offline install.

**Final result:** all 12 targeted tests and the complete nonincremental
TypeScript check pass on that own installation. The local verification
receipt is [validation.json](validation.json). An initial test fixture tried
to call `openDocx` twice on an initialized session and was rejected by the
native API; the final replacement test uses the application's actual
new-session/ref-switch model instead. No product behavior was changed to
accommodate the fixture. Independent code review remains pending with the
integration coordinator.

| Platform / check | Scope |
| --- | --- |
| Windows Node / current edit-WASM | Isolated measurements and real-engine regressions |
| Browser `/` and `/office/` | UI selection/scroll/edit/save checks not run |
| Windows native | No app interaction, installer, HID or save/reopen acceptance |
| Linux | Local/native/build checks not run on this Windows host |
| macOS | Native/build checks not run |

The integration coordinator owns combined-platform checks and any later
candidate intake. This change is outside the already frozen #443/#444 round.
It does not modify #437, clipboard behavior, the parked #403 investigation,
Presentation layout or CalDAV. No main, tag, release or CI dispatch was made.

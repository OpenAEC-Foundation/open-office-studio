# Presentation443: one-slide layout history

Product freeze: `2787abdddb65a0c76579dbbb1f0b0d77a2f40a0e`, based on freshly
fetched main `e482327ef97da7eded8a8ae98698a02f729b9abe` (2026.50.2).
Issue [#443](https://github.com/OpenAEC-Foundation/open-office-studio/issues/443)
is a bounded enhancement under77; it improves the explicitly documented history
reset of the existing design tools, not a newly reproduced regression or a new
layout-selector feature. Master-placeholder geometry remains a separate
unimplemented public-API dependency.

Exactly one actual existing slide with reset off now stays in the same engine
session and executes one public `setSlideLayout`. Existing identities, authored
geometry/content/placeholders and other parts remain intact. One separate Undo
step restores the previous layout, while earlier title history stays reachable.
The same layout is a no-op without a new edit or boundary. Selection/range
parsing determines the actual unique slide count: multiple slides and reset-on
remain on the unchanged original package/reload route, with the original
warning. Other design actions remain warned; the nine offered interface
languages explicitly distinguish one-slide Apply from changes clearing history.

The new path checks actual handle identity, version, original slide part/layout,
existing target, read-only command state and current active API/visibility/
mounted-dialog identity before and after the existing pending-input flush. A
synchronous busy guard prevents a second submission. Stale/invalid or closed
contexts refuse. SDK errors propagate without another mutation, replay or
reload fallback. No layout/master/OPC private API or vendor change is used.

**33 targeted Node/WASM tests pass, zero failures/skips.** The real placeholder
fixture includes original source ID999, title type/index, explicit geometry and
an unknown XML member. A genuine public SDK title insertion precedes layout
assignment; Undo/Undo/Redo/Redo, save and independent fresh engine compare every
package part to the corresponding original/edited/applied state. The live
assignment's relation semantics agree with old `pasLayoutToe(reset=false)`;
all other parts remain byte-identical. Negative controls cover no-op, invalid
indices/targets, read-only, busy/inactive context, post-flush version change,
same-version handle replacement, multiple targets, reset and terminal SDK error.
The original design tests continue to pass. Full TypeScript passes on this
freeze, and i18n checks pass with23 existing prepared-language warnings.
The earlier adapter-only type error is retained in the receipt chronology.

The separate import-only production UI consumer under
`qa/presentation-layout-history-20261215` is **DISABLED / NOT_RUN**. Eleven Node
contract/oracle controls and syntax pass. It uses a fixed synthetic title
placeholder/unknown-part fixture, real Outline keys, ordinary layout dialog
controls, same-layout no-op, document history, nine saved checkpoints and fresh
context reopening. No React-fiber, model setter or live document API mutation
is used by the consumer. The parent must bind exact source/build/receipt and
module inputs, enforce its original watchdog/drain and perform before/after
production-byte verification. Neither pure consumer checks nor a build prove
native or production UI acceptance.

Windows/Linux/macOS native and supported production browser routes are all
pending the sole integration coordinator's review and fixed-candidate checks.
This author ran only targeted Windows Node/WASM source tests, TypeScript,
locale and passive consumer-contract checks. Offline dependencies reused298
packages/downloaded0. No application build, browser, native GUI/capture,
server, CI host, PR, main merge, tag or release was started. Release ownership
remains with the other computer. Own shell calls are complete; no automatic
follow-up execution is authorized by this receipt.

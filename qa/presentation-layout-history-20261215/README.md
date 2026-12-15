# #443 production UI consumer — disabled, NOT_RUN

Import-only `runPresentationLayoutHistory({browser,url,fixture,output,budget,allocation})`.
No browser, server, build, SDK, CLI or case starts on import. The integration
coordinator alone supplies an independently source-qualified production build,
immutable receipt and inventory, isolated CI browser/host and fresh allocation.
The parent must verify source/build bytes before and after the case and record
served-byte claims. This consumer does not replace that verifier or create a
second builder/authority framework.

The explicit allocation needs `executionApproved:true`, exact40-hex source/tree,
64-hex receipt/fixture hashes, caseId
`presentation443-one-slide-layout-history`, and absolute stopAtUTC no later than
2026-12-15T14:00:00Z. CI=true, owned loopback `/` or `/office/`, at most five
minutes including ten seconds of cleanup reserve. Output must be a new private
directory. This document and `preparation.json` grant no execution authority.

`fixture.mjs` derives a fixed fixture from the hash-pinned fictional repository
Ontwerpvisie PPTX, adding one explicit existing title placeholder and unknown
XML part. All other source members remain unchanged. The parent supplies those
prepared bytes and their exact hash; the consumer never modifies a live model.
The actual intended UI route uploads this fixed fixture; real
Outline textarea click/keyboard single-character title-prefix edit; current
slide Layouts dialog, same-layout no-op, then a different existing layout with
reset off; genuine document Undo/Undo/Redo/Redo; nine real Save-as/download
checkpoints and a fresh isolated-context reopen with a second save. Real
keyboard selection in the ordinary browser dialog select is used. `page.evaluate`
only reads field/focus/selection facts; initialization installs passive event
observation and isolated settings. UI locator writes are normal file upload and
Save-as filename input.
There is no document model, React-fiber, API or DOM focus/selection setter.

First raw output is retained before each assertion. Independent ZIP-member/XML
part comparison requires unchanged content, IDs, placeholders, authored
geometry, unknown parts and relationships; only the selected layout relation
may differ from the title-edited checkpoint. The two Undo states and two Redo
states are compared to their own retained checkpoints, including the preceding
title edit. Fresh reopening must retain the final exact package projection.
One node check deliberately excludes a selected relation, but `layoutTarget`
separately requires the new real selected existing layout. Root must audit the
retained actual OOXML/relationships and images; successful pure checks are not
browser/native acceptance.

All HTTP outside the owned origin and all WebSockets are denied and recorded.
Service workers are blocked. Existing settings are isolated in new contexts.
The parent owns browser/server teardown and must run this child under its
hard original-clock supervisor with actual transport/process-group draining.
Promise timeouts alone cannot prove transport cancellation. The consumer owns
and closes only its contexts, records close failure and never claims cleanup
success after a timeout; parent cleanup/receipt gates still apply.

The module neither asserts native Windows/Linux/Mac acceptance nor performs OS
clipboard work. It has not been run. Same-issue Node/WASM tests qualify source
semantics; the production UI selectors/readiness and all platform results are
pending the coordinator's review and actual fixed-source test allocation.

Offline controls: `node --test qa/presentation-layout-history-20261215/contract.checks.mjs`.


## QA successor in the isolated parent branch

The original ef9 consumer is retained in Git. The 15 December parent successor adds a full fixture baseline sourcefloor, title-only XML gate, strict Relationships root/namespace and complete XML preservation outside the selected Target, and before/after original-clock guards for every actual input. `guardedChoose` specifically refuses all later keys after an overrun. Native Chromium textarea start uses Meta+ArrowUp on Darwin and Control+Home on Windows/Linux, with no fallback. These are preparation/oracle corrections only; the APP and product leaf are unchanged and actual production-browser execution remains NOT_RUN.

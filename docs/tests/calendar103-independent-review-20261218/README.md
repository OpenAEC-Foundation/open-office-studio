# Independent bounded CalDAV replay-conflict review — #103

Reviewed product: `8745b3d17dd3bdd655683373375e4c41861072ee`. Evidence head: `15fb56715310682b50861b0bf4180c24a5a36de8`, tree `f298df62c875ee26531d2c9fda92e4e56b34fb3a`. Freshly fetched `origin/main` remains `75cf4eaf6612afc769c03cad7110a9a363c304ca`. This review branch starts at the explicit evidence head and changes only this review directory.

No material source finding was identified in the bounded offline-edit → HTTP 412 change. The actual caller passes `uitRij=true` for replay, preserves the queued ETag, and avoids the direct-conflict GET/replacement path. A direct subsequent offline write persists `nu`, including a version learned from a preceding successful write. Marked conflicts remain in the persisted queue and are excluded from automatic replay. Further local edits retain the conflict and original version; deleting that local conflict copy does not issue a server DELETE. Other item UIDs continue to sync.

Independent automatic validation uses the locked dependencies already present locally. `caller.test.ts` parses the actual `Agenda.tsx` AST and executes its selected source bodies after TypeScript type erasure. It does not reimplement those bodies. The source excerpts, exact hashes and actual request/state traces are retained. The public CalDAV functions remain real imports; only React refs/state boundaries, localStorage, the confirmation/keychain shell boundary, and HTTP transport are injected. All requests use synthetic `dav.test` data. No live transport is permitted by the harness.

The four caller probes cover:

1. Offline edit, actual persisted-JSON reload, REPORT/replay 412, a second reload/refresh, persistent conflict-state initialization, a further local edit without retry, successful synchronization of another UID, and removal of only the local conflict version. Exact method/If-Match sequences are asserted; no GET or DELETE occurs.
2. A successful write returning `v2`, then an edit from an older object with renewed network failure: the second PUT uses `v2` and that exact version is persisted.
3. A deferred replay PUT, a new edit submitted through the actual `naarServer.current` callback, and a second refresh submitted through the actual `inRij`: only the initial REPORT/PUT can run while blocked; release yields PUT `v1`, PUT `v2`, then REPORT. Final visible title/version and empty queue are checked.
4. Actual `ontkoppel` while a queued replay PUT awaits its response: the resumed 412 cannot recreate the queue/calendar/items or send the next queued UID.

The 48 existing CalDAV tests and these four caller probes pass together (52 passed, zero failed/skipped). Nine locale additions were independently checked: only `agenda.caldav.offlineConflict` is added and the title placeholder is retained. The visible persistent notice is source-qualified at `Agenda.tsx:1303–1311`; no renderer or accessibility announcement was exercised. The author's 227-test/full i18n report is retained as author evidence and is not relabelled as an independent rerun.

The first independent harness attempt accidentally omitted the actual `zetRij` source declaration. That setup failure is retained, classified as a review-harness error, and corrected by selecting the real declaration. No product code or expected conflict behavior was changed.

Limits: one mounted component's scheduling/state model, not React scheduling, a packaged UI, native storage/keychain, live CalDAV interoperability, cross-window locking, or unmount/remount coordination during an in-flight write. Reload here reconstructs refs/state from actual serialized queue JSON after the preceding operation is complete. The disconnect proof specifically covers the queued 412 replay. Other HTTP error policies and all umbrella #103 requirements are outside this review. No issue, product file, CI, application host, GUI, credentials or main branch was modified.

Reproduce the targeted automatic checks:

```sh
node node_modules/vitest/vitest.mjs run docs/tests/calendar103-independent-review-20261218/caller.test.ts packages/email/src/agenda/caldav.test.ts
node node_modules/typescript/bin/tsc --noEmit
```

`review.json` and `manifest.json` bind the reviewed source and retained raw proof. The latter is stored with Git text conversion disabled so original report bytes remain unchanged.

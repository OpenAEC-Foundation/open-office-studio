# Prepared Windows SaveAs investigation (not dispatched)

Separate from the completed #388 native pass. Source55f303a170221ff518917cf0129149d9de842b42/tree229acc7e2df25daa42396ffc53ed12774b18b4b9/version48.2 and the existing Office15350071471/ZIP70cb.../NSISb5d03... remain fixed. No app build, product edit, installer download or native run has been started for this new investigation.

Four ordered rounds use the same generated fixture bytes, same path and persistent private profile: fast, owner-observed, fast, owner-observed. Each round edits/saves, exits normally, opens a new PID, removes the prefix and saves again. The fast arm defers the owner query until after the save terminal; the observed arm completes it before input. Four local guard tests include negative arm/fixture/profile/autofill cases.

Passive key event modifiers and native IPC receipts, exact saved XML, DOM dialogs, process ownership and timestamps are recorded. Earlier handled keydown may be unavailable; missing observations/timestamps cannot establish cause. On the first deviation preserve the untouched screenshot/DOCX before any Cancel and one toolbar-Save comparison. Never complete SaveAs. A later toolbar success can also be a readiness effect, not proof of a keyboard cause.

Maximum10minutes interaction/25minutes job. No further rounds after the first qualified deviation; no automatic retries. Four clean rounds would mean only NOT REPRODUCED, not that the earlier anomaly is resolved. Original463830FAIL and463855PASS remain unchanged.

Plan/source hashes and exact scripts are for integration review before allocation. The start manifest is intentionally absent.

Deadline review correction: the absolute interaction budget now races every pending probe operation, aborts its signal and disconnects only its CDP browser on expiry. Nested waits/CDP connect/default Playwright and synchronous ownership queries use remaining time. Cleanup has a separate 60-second absolute cap; partial/expired results remain inconclusive/failed. Each new PID must differ from its predecessor and its native CIM creation time must follow the previous normal exit. Three additional negative tests cover unresolved-operation abort, remaining-time propagation and reused/stale process lifetimes. No native run has been started.

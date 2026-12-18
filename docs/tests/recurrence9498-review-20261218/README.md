# Independent RECURRENCE-ID review — #94/#98

**PASS for the bounded source and automatic roundtrip checks; no material finding.** Reviewed leaf `f1df6816e4c0cf76c5efb3256c5e5aa633c8d2cd`, parent `075767a288fc0d301e4367db5e8cc50cb2c05b30`.

The leaf branch predates merged PR455. It is not treated as a replacement for current main. This review branch starts at freshly fetched main `ab7c5243ef3d053ee666ec4d729b873336e532d0`. Its product files are untouched. The test-only Vite config supplies the exact Git bytes of the leaf's `ics.ts` and `bestandslaag.test.ts` through a read-only load overlay; every other product source, including #103, remains from `ab7c5243`. The retained overlay inputs and exact two-file patch make that composition explicit. The main Agenda/CalDAV #103 implementation is byte-identical to independently reviewed `15fb5671`.

The writer now uses the master series' date/time value type and time zone for `RECURRENCE-ID`, while keeping the changed occurrence's own start/end type and zone. The date-to-time and time-to-date transitions retain the original recurrence key after parsing/writing/reopening, without restoring an extra original occurrence or emitting a duplicate EXDATE. With no master available, type is inferred from the stored occurrence key and the timestamp is emitted in the requested export zone; the retained key identity is qualified, not preservation of an unavailable original literal TZID. The new timed-key/all-day detached case also emits the needed zone block.

Independent checks:

- 80 combined tests pass: 27 leaf file-layer tests, 48 current-main CalDAV tests and five additional direct-production counterprobes. No skips in this combined run.
- Ten focused exception/counterprobes pass under `America/New_York`, and ten under `Asia/Tokyo`; 22 other file-layer tests are deliberately filtered out in each run. Actual Intl zone/offset observations are retained. The complete run was requested with `TZ=UTC`.
- Parent-profile negative control: the two actual cross-type regressions fail, retaining the extra original time/day. This uses the exact parent Git source and original regression tests; it is an expected RED, not a candidate failure.
- Counterprobes cover both transitions, UTC/floating/Tokyo export modes, detached keys, unknown X-properties, exact occurrence counts, and real current-main CalDAV `schrijf` output with If-Match. They also persist/reload a 412 conflict using the actual #103 queue helpers and prove no second automatic request.

Existing RRULE, skipped/moved occurrence, own-zone/DST, status, sequence and other file-layer variants remain covered by the passing existing tests. No public model/API signature or #103 product byte changed in the overlay. The author's 228-test/TSC report is not relabelled as an independent full-suite or combined TSC run here.

No live CalDAV, packaged app, GUI, browser, native host, CI, SDK/app build, issue status or main branch was used/changed. These are Windows Node automatic source-composition checks, not Linux/macOS/native/UI/interoperability acceptance or proof of every #94/#98 requirement. Source-local zone-library behavior is tested; arbitrary custom TZIDs and all remote-calendar implementations are not newly qualified.

Reproduce the combined check from this review worktree with its qualified locked dependencies:

```sh
TZ=UTC node node_modules/vitest/vitest.mjs --config docs/tests/recurrence9498-review-20261218/vitest.config.ts run packages/email/src/agenda/bestandslaag.test.ts packages/email/src/agenda/caldav.test.ts docs/tests/recurrence9498-review-20261218/counter.test.ts
```

Only the explicit review profile `OOS_REVIEW9498_CONTROL=parent` selects the expected two-red parent control. It provides no execution authority. No actual product file is written by either profile. `review.json` and the Git manifest bind the source composition, test outputs and raw serialized ICS/CalDAV traces.

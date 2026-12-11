# C2 actual browser evidence: independent offline audit

Result: **PASS_BOUNDED_THREE_PLATFORM_BROWSER_EVIDENCE** for APP
`55944b6442c90074f53e9c02659993582a575710`, tree
`daa88666552ce6194da294643d77d0e9c0b1616a`, and QA
`34710c76d42f59bb94fabb175cf99c4bc139a173`.
This supplements, and does not replace, source review `8953c316`.

Run `48761101173`, attempt 1, has three final successful platform jobs:
Linux `149900957166`, macOS `149900956382`, Windows `149900957101`.
Each retained run API is an earlier in-progress snapshot; its null conclusion
is preserved. Final platform conclusions come from their linked final job APIs.
The immutable official artifact APIs, whole archives and all member inventories
are retained unchanged under each platform's `raw/` directory.

`../runtime-audit.py` independently reads each ZIP without using extracted
application code. It checks all 252 member CRCs, safety, uniqueness, sizes and
SHA-256 values; request bytes; actor, API and upload timing; all 40 canonical
QA-manifest inputs; both actual Git trees; the complete 6,917-entry APP inventory
and actual QA-only delta; the first-step 35/5/3-minute clock, absolute limits,
five-minute shared interaction deadline, and all 11 owned supervisor exit and
stream records per platform. No new application, browser, SDK, test, build,
host or download was started by this reviewer.

Both real production routes, `/` and `/office/`, have source-bound build receipts
with 717 and 625 files respectively. Recorded served SHA values match those
receipts; edit/layout WASM served hashes also match the canonical APP vendor
blobs. Source control flow requires receipt and source verification before and
after the successful children and after each parent step. The frontend bytes
themselves are absent from these archives: these are recorded verifier/server
claims, not this reviewer's independent rehash or instantiation of the full
built frontend. The hosted builder intentionally uses base `./`. On Windows,
builder, lock and standard-tab source hashes are the exact CRLF expansion of
the corresponding LF Git blobs; original receipt bytes remain unchanged.

All **60 actual Writer DOCX checkpoints** independently pass ZIP/CRC/XML and
internal-relationship validation plus exact per-character direct and inherited
bold/italic projection. The fixture's used style chains and defaults contribute
no hidden emphasis. For #435, both the untouched immediate and one later
completion checkpoint have exactly `CONTROL: BOLD ITALIC tail`: plain prefix,
bold offsets 9–12 and italic offsets 14–19. The Linux root packages differ in
ZIP hash while their exact text/style projections agree; package-byte equality
is not required. The completion marker is observed UI delivery, not SDK receiver
acknowledgement or an observation of internal selection/range values.

For #433, each route retains a correct rich control, plain first fast paste and
rich second ordinary paste. Actual keyboard gaps in milliseconds are Linux
9.4/15.3, Mac 129.4/80.9 and Windows 103.4/73.7. Each route records three trusted
paste events into the current editable Writer body, rich/plain/rich MIME,
matching genuine key events and platform modifiers. #435 records one genuine
ordinary rich paste following the typed prefix. Undo changes the actual state;
Redo and a fresh-context reopen preserve exact text and formatting. No unsupported
assumption about undo granularity is used. All first files are saved before
semantic assertions and are retained even on failure by the unchanged consumer.

The Mac #433 route is explicitly **functional CDP intent coverage**, using one
`PasteAndMatchStyle` raw-key command with modifier bits 12, balanced press/release,
actual plain-paste acknowledgement within 500 ms and detached CDP sessions.
It is not physical Mac shortcut or native macOS Office acceptance. Linux and
Windows use their actual Control shortcuts. All cases use a real isolated
Chromium Clipboard API; no cross-application system clipboard claim follows.

All 24 original critical Writer PNGs were viewed; they agree with the persisted
text and visible emphasis. Some transient status bars lag visible complete
content; no latency or total-count-render acceptance is inferred. Standard tab
reports record 10 passed cases per route; retained #356/#361/#362/#363 reports
are passed at this exact APP source. Their original limits remain: EPUB/browser
save and reimport, table/history controls, ribbon geometry, and localized style
labels are bounded checks, not full format or native acceptance. Two additional
EPUB saved DOCX containers per platform also pass independent XML/relationship
validation. The many toolbar PNGs are hash-qualified, not all independently
visually reviewed.

Each of the six Writer children reports contexts, browser and server closed;
leaf contexts are closed without cleanup errors; all owned supervisor roots
exit 0 with no signal or timeout. This does not claim arbitrary OS descendants
were exhaustively inventoried. The review opened no GUI/capture/runtime and all
own audit commands exited. Source admission limits remain: later input or
multiple pending rich operations cancel uncertain formatting; SDK-internal
session/sticky APIs require requalification on upgrade. These positive bounded
cases demonstrate the requested fixes for the qualified fixture and routes,
not universal rich-text or native-platform acceptance.

Reproduce the offline audit with the bundled Python executable:

```text
python ../runtime-audit.py --repo <repository> --cache <root platform cache> --output <new audit.json>
```

The cache needs only the retained `original-proof.zip`, `run.json`, `job.json`,
`artifact.json` and `members.json`, so each retained `raw/` directory can be used.

# Receipt-only Spreadsheet Enter diagnostics — PR450 follow-up

**Pure/source controls PASS; native execution NOT RUN; root review pending.**
This is not a product fix, a retry, a resolution of the original Linux failure,
or native #448/#403 acceptance. The original source/run/job/proof is linked in
`receipt.json` and remains FAIL with cause unproved.

## Controlled source and scope

Explicit base: `f7681531b1921820d84f06d5c2f50e32cb772f3f`. Fresh origin/main was
5ba360f9 at task start; the requested controlled f768 was used, without retargeting.
The original batch helper is SHA
`beed456446a145529bb1080c9ed3f3e6b4f52a549fb01bf9716fd59910a22071`,
identical to the failed 747f0bc7 helper. Only
`scripts/proef-native-editorbatch.py`, three pure-test/data files, and these proof
documents change. No app, SDK/vendor/Rust, workflow, existing WebKit controller,
other test flow, main or release changes are included. The #448 branches stay fixed.

## Added receipts, with the original input unchanged

The existing first Spreadsheet edit session is wrapped by `RasterReceipts`.
The main call supplies its existing output directory plus `raster-receipts/`.
Other callers can retain the original behavior with `proof_dir=None`.

- Before opening the synthetic workbook, copy its exact original disk bytes/SHA
  to `original.xlsx`. On a functional failure inside the edit session, preserve
  post-failure disk bytes/SHA before the existing context DELETE and temporary
  cleanup, without issuing Save or altering the file. Outputs are exclusive, not
  silently overwritten.
- Piggyback passive setup/snapshot on the existing focus/select call, and snapshots
  on the existing two value-read loops. There are **zero extra WebDriver requests
  or UI actions**. The original focus/select statements, key action batches,
  single commit Enter, A2 equality/failure message, 45-second waits, and existing
  controller's 60-second transport timeout are unchanged. No extra failure-time
  RPC, screenshot, wait, getter barrier or input retry is introduced.
- Record actual field focus/value/caret/rect, intended tab/visible pane/grid,
  actual module URLs, session and document focus. Committed selected mirror
  addresses are separate from the name-box draft. Own program/file PID,
  start ticks and command hash are read through bounded `/proc` inspection;
  foreign command lines are not read after an executable mismatch.
- A passive bounded event ledger records trusted/key/modifier/target/focus/input
  observations. It is installed after the app: an absent Enter event may have
  been hidden by an earlier listener and is **NOT proof of non-delivery**.
  The source-derived intended Enter batch and request/completion timestamps are
  separate from actual events. Empty delivery evidence marks diagnostics incomplete.
- Keep first/changed/last observations. Failure DOM means the **last actual poll
  before failure**, with timestamps, not a fictional new observation afterward.
  Selected fields and a small DOM attribute prefix are retained; this is not a
  full DOM/visual capture. No SDK/model API or input-flushing getter is read.

The original functional getter is evaluated outside the diagnostic catch. Broken
or capped diagnostics return the unchanged actual value to the unchanged
predicate. Collection/serialization/IO failures do not replace the original
exception. If context cleanup raises a secondary error, the original primary
exception/traceback is restored and both are recorded. There is no cosmetic PASS.

## Honest lifecycle and provenance

The receipt covers only the first edit session. A returned UI-close source path,
cleared session, remaining owned PIDs and wait/no-signal gaps are separate fields.
The existing controller's UI-close/DELETE behavior is not rewritten. Actual owned
wait status and WebKit process-tree cleanup remain unknown; later outer driver
termination is outside this receipt and is not certified. A remaining owned app
marks diagnostics incomplete.

`harnessSource` identifies the harness GitHub SHA when available; the receipt does
not label it as the application source. `applicationSource` stays null pending
parent package/source qualification. Join the existing `resultaat.json`
program/frontend hashes and actual module/process receipts to the root's immutable
package inputs. No earlier app result is relabelled to this harness pin.

## Bounds and measured overhead

Hard data limits: 64 events, first + eight changed + last snapshots, 16 committed
addresses, 16 DOM-prefix nodes, 128 value characters, 8 KiB snapshot/1 KiB event,
128 KiB final JSON and 8 MiB per synthetic disk copy. Overflow is explicit and
never treated as complete. Observer IDs reject stale ledger reuse; they are not
execution authority or a new allocation protocol.

CPU monitors: event collection 10 ms cumulative, snapshot work 100 ms cumulative
with 2 ms checks between operations, Python receipt processing 100 ms. Copy IO
above 200 ms is flagged. These bounds do not preempt an individual DOM or OS call;
any overshoot is reported. Parsing/transport/OS latency is not hidden in a claim
of a strict native overhead ceiling. No deadline is reset or extended.

Actual pure measurements are preserved in `raw/js-overhead.json` and
`raw/python-overhead.json`: 200 fake-DOM probes, 200 full real-wrapper compiles
including the original name-box getter, plus 200 Python observations and two
1-MiB copies. The pure smoke envelope is one second per measured group, with
explicit caps. These are **not native timing or no-interference evidence**;
native overhead/transport timing must be measured only in a separately reviewed
allocation. The existing 45-second functional clock includes its existing reads;
no extra diagnostic read is inserted after expiry.

## Controls and immutable qualification

Run only the pure controls:

```text
python tests/test_native_raster_receipts.py
```

All 16 tests pass. They execute the actual embedded JS in a fake DOM and exercise
original getter/focus errors, ledger/snapshot/disk/JSON budgets, stale identity,
changed context, missing late events, incomplete process evidence and preservation
of the primary error through diagnostic/cleanup errors. No native driver, browser,
app, clipboard, host, CI or build is started. Node and Pillow are existing project
requirements; no dependencies were installed.

The portable baseline fingerprints in `tests/native_raster_baseline.json` were
independently generated from the exact f768 Git bytes. They require no ancestor
fetch in a shallow CI checkout. Eight original components (including the entire
WebKit class, `wacht`, Writer and Presentation functions) stay byte-identical;
legacy key calls and the actual focus/select argument are AST-identical. Main is
AST-identical after removing only the new proof-directory keyword. Actual A2
comparison remains equality, not a looser predicate. Original source checks and
all limits are in `receipt.json`.

The first two development control failures (a collector closure bug and explicit
UTF-8 source reading), and a later missing baseline-fixture entry, are preserved
as QA setup failures in `raw/`; their fixes do not alter product expectations or
explain the original native failure. The intentional serialization-fault warning
in the final passing log is a negative test, not a live-app observation.

No new lane/host/build/allocation/retry is authorized by this patch. The integrator
alone decides whether the existing no-build native-linux-353 lane is suitable
following this source review. No automatic resumption. Hard stop 15 December
15:00 CET, wind-down 14:40, evidence/cleanup by 14:50. Own test processes finished;
no app/browser/server/capture/helper resources were started or left running.

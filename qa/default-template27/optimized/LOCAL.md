# Disabled explicit Windows-headless-local lane

This is preparation only. No browser/host is started by these files being
imported or committed. `local-request.disabled.json` has false allocation/review
flags and null live paths, QA pins, nonce and parent-clock fields. Root must
review the exact new source/manifest, bind a real review receipt and allocate a
fresh execution before invoking the parent entry. There is no auto-retry.

## Existing output, truthful local identity

Only the exact C2 source `fe4796f7…` and the original joint46416788828 Suiteoutput
are supported. Root's `build-output-qualification.json` SHA
`34f2d67d…` is mandatory. It qualifies only the completed build/output: original
joint and consumer outcomes remain **failure**, and functional acceptance and
new-consumer permission remain false in that old receipt.

The local child rechecks that exact root qualification, the already-present
115046597-byte ZIP's SHA, complete792-file output inventory, old receipt and
entire unchanged Office envelope. The old producer execution and budget are
never rewritten to look local. The local request has a separate explicit
`local-win32-<nonce>` ID and `windows-headless-local` host identity. No GitHub
environment variables are invented, and execution under `GITHUB_ACTIONS=true`
is refused. This output cannot certify later C3 code.

AppRoot must be a clean exact C2 checkout, distinct from QARoot. Its actual
builder/lock bytes are bound and dependencies still resolve **only from AppRoot**
with the existing real-path/version guards. No QA fallback, install, builder or
artifact downloader is added. Missing qualified dependencies are a prerequisite
failure, not permission to acquire them. The existing byte server/egress block,
actual notes focus/history preconditions, all strict target XML oracles,
immutability and cleanup logic are one shared browser body.

The original authoritative verifier requires output under AppRoot; this lane
does not pretend an external extracted output satisfies that path. It explicitly
uses the canonical #401 `verifyBundle` full-receipt/inventory validator (pinned
builder/lock/producer metadata), plus #27's independent type/size/hash inventory,
and repeats the same recheck after cases. The verification lane is identified
in the local report. The Linux-CI entry retains its original validateRequest,
readSharedClock, verifyInputs and authoritative verifier gates.

## One original root parent clock and existing owned-child supervisor

Before any new execution step, root creates one immutable clock **outside** the
fresh output directory and records its SHA in the reviewed request. Schema:

```json
{
  "schema": "default27-local-parent-clock-v1",
  "kind": "windows-headless-local",
  "executionId": "local-win32-<fresh32hexnonce>",
  "nonce": "<same32hexnonce>",
  "source": "<exactC2>", "tree": "<exactC2tree>",
  "qaSource": "<reviewedQAhead>", "qaTree": "<reviewedQAtree>",
  "deadlines": {
    "jobStartEpochMs": "<actual first local parent start in integer ms>",
    "workDeadlineEpochMs": "<same start +17min>",
    "cleanupDeadlineEpochMs": "<same start +19min>",
    "uploadDeadlineEpochMs": "<same start +20min, local finalization only>"
  }
}
```

Those quoted placeholders are documentation, **not a runnable clock**. The
legacy budget field names do not mean a GitHub job exists. Both parent/child
require the same raw clock SHA, source/QA/nonce/ID and exact deadline intervals;
neither creates a clock or replaces elapsed setup time. Root's issued-at and
authority-stop timestamps must contain the whole original interval.

`reference401/{supervisor.mjs,contracts.mjs,pins.json}` are byte-for-byte copies
of canonical commit `80e94507446109eca2320cae9b48430ea7956850`, not the author's
later WIP. Only the unchanged `superviseOwnCommand` export and read-only output
validator are used; no #401 cases, API calls or CLI main is invoked. All three
bytes/hashes are qualified before import. The external supervisor launches only
its own child PID, uses its existing Windows taskkill `/T` timeout path, and has
the same original +19 cleanup stop. It receives no input PID. Child environment
must match actual parent PID, execution ID, raw clock hash and deadline; tokens
are removed before that child starts. No D410 `/proc` protocol is used locally.

The supervisor proves its spawned root's exit, not an independent successful
post-exit OS inventory of every descendant. Do not inflate that receipt into a
stronger claim. Browser-context/server closure must also pass in the consumer;
timeout, unconfirmed cleanup, missing report or late finish cannot pass locally.

Only root, after review/allocation, may invoke:

```text
node qa/default-template27/optimized/local-supervisor.mjs <frozen-request.json> <requestSHA256>
```

The child entry cannot run unsupervised. Local document downloads are required
test artifacts, whereas no production/bundle download occurs in this lane.

## Preparation evidence and remaining runtime gates

The direct local/context tests cover disabled requests, wrong host/CI spoof,
absent/wrong root qualification, time uplift/stale clock, parent ownership and
unchanged original overall failure. Reference-module import starts no child.
Linux request/notes guards are rerun alongside them. These are pure/synthetic
preparation checks; no browser, native app, server, recording or CUA session is
started. Actual Windows execution and its source/focus/PPTX/cleanup result stay
pending root review and allocation.

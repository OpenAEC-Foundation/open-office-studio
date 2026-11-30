# #375: retained-host proposal for central review

Status: proposal only, from clean `e38510eca89af7207269188a6b738427c3ecd4b1`.
No build, VM, native test, host registration, package installation or dispatch
has been started. Neither allocation below is authorized by this document.

## Reviewed partial evidence

On 30 November the retained 176697-byte ZIP was rehashed against official
SHA256 `a0bb5f543fdfa828e0ca91f80fe111da481b1b2653a43a55df46705ab2601877`.
All 29 completed stage logs match their recorded hashes and have exit zero.
The partial compiler log also matches its recorded hash. Run `45398226670`,
attempt 1/job `138459618404`, was cancelled at the user's early stop while
`startup-test-binary` was compiling. The four arms are all NOT RUN; there is no
matrix artifact, original strict red, usable binary/profile binding or color-fix
acceptance. The completed CLI prerequisite make alone took 3477.79 seconds.
The original importer was not changed. See `2026-11-30-partial-review.json`.

The repository's read-only runner API currently returns zero runners. All 36
visible cache metadata entries were inspected; none is a verified eligible
LibreOffice source/workdir checkpoint. Runtime-package and math-core caches are
not assumed to be one. This does not inventory every possible organization host;
integration has not assigned an eligible retained host to this task.

## One strategy: two allocations, same retained Linux host and directory

Use one integration-assigned, existing persistent Ubuntu 24 x86_64 QA host, with
an isolated persistent task volume. Do not commission a paid host or start a new
VM without separate authorization. A normal disposable GitHub-hosted job is not
the proposed handoff mechanism. Root must first supply a host/runner identity,
exclusive lease, approved writable prefix, storage owner and explicit expiry.

Keep the build under an approved path such as
`/srv/oos-qa/issue-375/<allocation-id>/`, outside runner workspace/temp cleanup.
The current harness puts it in RUNNER_TEMP; that must be changed only in an own
reviewed harness delta. GitHub documents that runner.temp is emptied at job
start/end: [primary runner-context documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#runner-context).
Keeping only instdir or an artifact URL does not preserve the incremental build.

No host exists by assertion: host assignment and its retention guarantee are the
current blocking precondition. If root cannot provide them, stop before another
cold checkout. Do not silently substitute an ephemeral VM, an unverified cache
or another runtime.

## Immutable source and actual environment gates

- Upstream `9dea406ab7695df6325b11b0e19fdca8db4b7276`, tree
  `f96d5442101820c26fd9f19c15065d4ae7e63150`.
- Importer patch SHA256
  `e29ec641661c7d114606f058d2e36c5744673cf6ea1781590938d9c5d927f2b4`;
  it remains unapplied during diagnosis.
- Test/controller reference `a0e2163a368832c9f4559991f691c29df5d0facd`;
  neutral C++ patch SHA256
  `1e7134852548e4f37b1073755882ab1a42ed0f63931acca8c62624364b358a84`.
  Existing UI patch, genuine UOP and synthetic inheritance fixture stay pinned.
- Preserve the reviewed configure flags, GCC13/G++13, JDK17 and distribution
  Python/header/lxml binding. Record actual compiler/linker/JDK/Python executable
  hashes, package versions, OS/libc/image identity and external archive hashes.
  No system-Office fallback, dependency substitution or reconfiguration on reuse.
- At least 4 available CPUs, 15 GiB physical RAM and a proposed 130 GiB free in
  the exclusive persistent filesystem before acquisition. Before a second full
  snapshot, additionally require free bytes >= measured tree bytes + 10 GiB.
  No system cleanup or automatic resource upgrade. Insufficient storage stops
  further processing while preserving the original task directory.

## Allocation A: original-importer diagnosis plus durable checkpoint

Proposed separately reviewed upper bounds: 300 minutes total = preparation 45,
compiler plus four-arm tests 210, checkpoint/retention I/O 30, final cleanup/upload
15. These are a requested new allocation, not an increase already made to the
old 260/270 controller. Root records fresh absolute epochs and can impose an
earlier user stop. The supervisor must hard-bound each phase including file I/O;
the execution phase cannot consume retention or stop reserve. No automatic retry.
Concrete order/caps: preparation 45, cold compile 195, pre-matrix checkpoint 15,
matrix including identity/profile I/O 15, final evidence/retention 15, cleanup 15.
Thus compile plus matrix stays 210; neither checkpoint slice is borrowed time.

1. Verify host lease/path ownership, no critical Linux queue conflict, resources
   and exact inputs before the large checkout. Build only the original importer
   with the existing reviewed tests and neutral initialization.
2. After a completed test-binary build, stop all owned execution and make an
   immutable pre-matrix checkpoint. If interrupted earlier, preserve the partial
   tree and label it PARTIAL, not a reusable completed binary.
3. Run exactly blank-A/blank-B/UOP-A/UOP-B on the same test binary/runtime/config/
   UI bytes and fresh retained profiles. Existing count, teardown, full original
   assertion and identity gates remain. A crash remains FAIL. No extra arm,
   chosen theme, setter, Hidden, skipped view or relaxed assertion is proposed.
4. Save raw logs, source-derived observations, actual profile identities and
   matrix result. Stop execution and retain the tree even if an arm fails.
   No importer/full-draw/engine continuation in Allocation A.

The primary retained state is the entire task directory: `.git`, patched QA
sources, authentic fixtures, config_host files, workdir, instdir, external-tars
and package/toolchain receipts, including resolved build-time link targets.
Keep the original absolute layout; moving it to a new run-ID path can invalidate
generated makefiles and symlinks. Preserve paths, modes, symlink targets, file
sizes and SHA256 in a manifest; record host/volume/allocation IDs and allocated
root. Reject links escaping the approved task root except independently bound
system dependencies. Record raw binary and linked-library hashes explicitly.

Within the separate retention slice, produce a task-owned recovery archive of
that complete quiescent directory and a manifest/byte count/digest. Do not export
a live make tree, partial archive or tar containing credentials. The build
environment/profile must contain no secrets; do not include Actions credentials,
SSH material or unrelated host directories. An unfinished archive is labelled
incomplete; the original persistent directory remains retained. Root reviews
archive completion before allowing the next phase. No multi-GB public upload,
release ZIP or cache eviction assumption is introduced.

Proposed retention: host directory and recovery archive on root-approved private
persistent storage for seven days after checkpoint, with an explicit expiry in
the receipt. Export only compact reports/manifests/raw test evidence as a normal
versioned QA artifact, proposed retention 30 days; pin actual producer/run/job,
artifact ID, full ZIP digest and actual expiry. Keep verified evidence in this
QA branch. No automatic resume, lease extension or deletion job is scheduled.
Root owns the eventual retention/release decision; stop all owned processes
between allocations without deleting the retained build state.

## Root checkpoint decision, then Allocation B on that same host

First review the four actual outcomes and the required original stale-theme red.
No original red may be inferred from the cancelled witness, a marker alone,
startup failure or teardown failure. If the startup hypothesis is unsupported,
retain that failure and stop; do not spend a new cold build by default.

Only after root accepts the real baseline and explicitly releases Allocation B:

1. Verify the same host/volume/absolute path, full checkpoint manifest, original
   importer and QA bytes, package/compiler/libc binding and fresh profile route.
   Run a no-change incremental check on the concrete final link target, not the
   phony CppunitTest goal; unexpected rebuild/reconfiguration
   or changed toolchain stops for review, not a silent cold rebuild.
2. Apply only the pinned importer diff, verify its exact patched file hash,
   incrementally compile it, and run full xmloff_draw with the unchanged controls.
   A true test-initialization failure remains FAIL; any required wider setup
   change is a separate review, not permission to prewarm every test silently.
3. Execute the built converter and independent source/content/RGB oracle, actual
   engine edit/Undo/Redo, PPTX save and fresh-process reopen. Bind the new source,
   patch/configuration/test binaries/runtime ELF, and retain raw results. This
   is not P2 reuse, a portable runtime, a product asset pin or native/visual pass.

Proposed separate B budget: 90 minutes = identity/restore checks 15, incremental
compile/full draw 40, converter/engine/save/reopen 20, result checkpoint 5 and
cleanup 10. No new VM and no cold acquisition. Every phase remains supervised;
failure/time exhaustion keeps the checkpoint and stops without retry. These
bounds are requests for review; they grant no execution today.

Windows/macOS/browser/native integration remains a later product acceptance
scope. Main, release, versions, catalog claims and runtime pins stay unchanged.

## Minimal implementation claim, only after plan approval

Own `.github/workflows/qa-presentation-375-0c73.yml`, `source_build.py`,
`source_supervisor.py`, a separate checkpoint/restore verifier and focused
negative controls, plus these QA docs. No shared builder or product editor.
The exact host path/retention binding and phase budget changes must be reviewable
before dispatch. Controls must reject wrong owner/path/manifest/toolchain, moving
absolute paths, escaping links, incomplete archives and exhausted deadlines;
they must exercise stopping without deleting a preserved checkpoint. None of
this retention code has been implemented or claimed tested by this plan.

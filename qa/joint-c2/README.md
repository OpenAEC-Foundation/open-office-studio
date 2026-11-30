# Disabled C2 joint browser administration

This is a root-owned **administrative proposal**, not an allocation, build, test
result or workflow dispatch. Only this QA folder and QA-branch workflow entries
are changed; C2 application files remain byte-identical. On this own branch,
the already registered `office-tab-focus.yml` path becomes manual-only joint QA.
No main workflow is modified. The new `joint-c2-browser-admin.yml` stays disabled.

Fixed inputs:

- application C2 `fe4796f778524115e3769fcb88059b0588684d52`;
- D410 producer `89e605584eb9016c8bab2c43f4d99854affb9273`;
- #27 consumer `afb59e8886e2e43c9de7d20b398c71d552c4e426`.

The request remains `executionApproved=false`, `reviewApproved=false`, cache
use/derivation unapproved, and admin review/source, nonce and authority fields
null. Provider `fb34044e…` and its exact paths are recorded metadata, not permission
or a transfer. Root must independently review
the final admin bytes, the actual source and producer manifests, and the exact
cache provenance. A separate future runtime JSON binds that review, a fresh
nonce, run/attempt1, actual roots and input hashes. No author flags imply approval.

## One existing producer and one clock

The first workflow process creates the D410 `joint20` clock before any checkout,
tool/cache restore or dependency installation. It is immutable: +17 minutes
work, +19 cleanup and +20 upload, with shared 6/4/6/1 minute phase caps. Node22
and pnpm11.25 are explicitly installed and version-checked. Those actions consume
the **same original setup allowance**, so an overlong checkout/tool/cache setup
fails before the producer starts. Job timeout20 is an outer ceiling, not a new
consumer allowance. Upload only runs after its guard confirms one original
minute remains; each action itself is capped at one minute. The complete Suite
output, its build receipt and exact Office envelope are retained in a separate
`joint-c2-complete-suite-output` artifact for later tests on the same bytes.
The proof artifact has a second guard on the **same** original cutoff. If either
upload cannot fit, the guard/job fails; upload duration and completeness are not
inferred as passed from this proposal. Two serial uploads are not guaranteed to
fit if work/cleanup consume the full allowance.

The job gate permits only manual `workflow_dispatch`, actor `jungle-diff`,
attempt1 and a root `executionApproved` request. The **first inline gate**, before
all actions, additionally checks the exact own-branch `office-tab-focus.yml`
workflow ref and execution ref; `WORKFLOW_SHA == GITHUB_SHA == admin.source`;
review approval; and fresh 32hex nonce format. Absolute root authority timestamps
must be present: `issuedAtEpochMs <= firstStart`, with at least20 minutes left
before `startNotAfterEpochMs`. Thus the original +20 upload cutoff is contained
within that authority. Those timestamps are never inferred from elapsed setup.
The adapter rechecks the context against the **same** firstStart, not a later
new20-minute window. Actual inline-gate AST execution has positive and wrong
actor/event/attempt/ref/SHA/nonce/future/stale-authority negatives.

The unchanged producer supervisor is imported only after clean exact checkouts
and helper hashes. The only command adjustment is shallow `app-fetch --depth=1`.
The Chromium command remains the producer's exact `pnpm exec playwright install
chromium`, guarded against `--with-deps`, sudo or any other installer. Ubuntu22's
hosted image must supply existing OS libraries: the actual browser executable's
`ldd` check hard-fails before the frontend build if any library is missing.
Unlike the broader original `office-tab-focus.yml` setup, this scope does **not**
install system dependencies. Such elevated processes could be outside D410's
readable `/proc/environ` ownership contract, so no hidden root tree is accepted.
The producer's
actual `run_stage` still owns each process, phase deadline and descendant cleanup.
Cache-copy and semantic prerequisite checks are also supervised stages. No
second supervisor or Suite builder is introduced. Producer stages/consumers are
otherwise unchanged, including its separate small print-component build.

The callback reads the **actual** one Suite receipt, allocation and complete
envelope, rejects any field mismatch, constructs a separately retained runtime
#27 request and calls `stage(node, .../run.mjs, ..., 'counter27-consumer',
phase='consumers')`. Both consumers share the same original consumers phase stop;
there is no reset between them. Existing D410 audit remains last. No Suite-core
regression scope is added.

## Prerequisites are a real remaining gate

Source inspection found that the existing builder calls `kopieer-assets.mjs`.
Production mode requires complete hash-pinned extra-font and dictionary caches.
`bouw-spelling-wasm.mjs` would invoke Cargo if its computed source-key cache were
absent. This proposal **does not grant a cold Cargo build or hide that condition**.

The provider is a separate exact, shallow, sparse QA-only Git checkout at
`fb34044e620f6dae85e19d4be8b223e671e2f030`; no cache transfer was performed here.
Its source/tree, ZIP path/size/hash, embedded metadata digest, external
manifest path/hash and EOL derivation receipt path/hash must all be bound by root.
No default key, prefix fallback or artifact search is implemented. The external
manifest schema is `joint-c2-prerequisite-cache-v1`, with a complete `files` map
of payload-relative paths to `{size,sha256}`. ZIP members must be exactly those
payloads plus `CACHE-MANIFEST.json`; the latter is independently hash-bound and
retained as provenance, never copied into the app. Only
`.local/lettertypen-cache`, `.local/woordenboeken-cache` and `.local/spelling-wasm`
are permitted; all three must exist. Symlinks, special files, duplicate/unknown
members, changed hashes, missing entries, stale reused target caches or absent
approved provenance fail before any app write. No provider transfer is performed
by this authoring.

After copying those caches into the freshly checked C2 AppRoot, the actual source
font/dictionary validators run offline without copying, and `bronHash()` selects
the spelling cache. The existing WASM header and dependency-license files must
exist before the builder may start. A CRLF-versus-LF source-hash difference is a
**blocker unless separately reviewed as an explicit cache derivation**. The
provider must supply the original110-payload ZIP unchanged (SHA `79440c67…`),
the exact proposed EOL receipt (SHA `48b77a75…`) and original C1 WASM provenance
(SHA `ff8eb692…`). `derive-cache.mjs` is a separate supervised administrative
stage. Before copying anything, it compares all three actual LF Rust inputs to
canonical C2 Git blobs, reconstructs and verifies the recorded original CRLF
hashes, verifies the recorded 663/f351 fingerprints and actual production
`bronHash()`, and checks the absence of byte-includes/raw literals/build scripts.
Only then, and only with explicit root derivation approval, it may create an
absent `f3518dadbbf2a045` directory and exclusively copy exactly the six named
WASM/license files. All original110 payloads and source bytes must remain equal;
the complete resulting inventory must be exactly116 files. This is labelled
`DERIVED_CACHE_LOCATION_FROM_EOL_EQUIVALENT_INPUTS_NOT_REBUILT`, with unknown
original compiler identity and no reproducible-build claim. It is no generic
cache alias or Cargo fallback. Original metadata and the external payload
manifest are pinned and retained by allocation; a passed qualification reports actual hashes/tool
versions and Chromium `ldd` libraries. That is prerequisite qualification, not a
claim that a browser, spellchecker or app function has run.

## Validation and limitations

`admin_test.py` is pure contract/file-fixture QA. It never performs a checkout,
install, app build, live network request, workflow dispatch or app/browser start.
Cache fixtures are deliberately synthetic and confer no real resource acceptance.
The 23 Python admin contracts and 7 Node derivation contracts pass locally.
The latter read only three canonical Git source blobs plus synthetic six-file
fixtures; **no original cache/WASM was copied or derived locally**. The exact
48b77 receipt is retained unchanged as `reference-eol-receipt.json` for replay.
`node --check` validates syntax only. An existing YAML parser was found in the
primary runtime's `playwright-core/lib/utilsBundle.js` utility export; both
workflow files parse with unique keys and zero errors, without a browser start
or installing dependencies. `yaml-parse.json` records parser/file hashes and
selected structure checks, not live GitHub workflow acceptance. Linux process behavior,
actual first-step clock/setup timing, apt/Playwright installation, full valid
cache provenance/derivation, Node/pnpm/C2 build, both real consumers and official uploaded
artifact review all remain pending. No native Windows/Linux/macOS test is claimed.

No main/tag/release writes, product-file edits, shared browser/CUA sessions or
recordings are part of this administrative preparation.

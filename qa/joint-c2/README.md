# Disabled C2 joint browser administration

This is a root-owned **administrative proposal**, not an allocation, build, test
result or workflow activation. Only this new QA folder and its disabled workflow
are changed; C2 application files remain byte-identical.

Fixed inputs:

- application C2 `fe4796f778524115e3769fcb88059b0588684d52`;
- D410 producer `89e605584eb9016c8bab2c43f4d99854affb9273`;
- #27 consumer `afb59e8886e2e43c9de7d20b398c71d552c4e426`.

The request remains `executionApproved=false`, `reviewApproved=false`, cache
provider unallocated, and admin review/source fields null. Root must independently review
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
minute remains; the action itself is capped at one minute.

The unchanged producer supervisor is imported only after clean exact checkouts
and helper hashes. The adapter exposes exactly two command adjustments, with
strict expected-command guards: shallow `app-fetch --depth=1` and Chromium
`install --with-deps` (as in canonical `office-tab-focus.yml`). The producer's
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

The provider is a separate exact, shallow, sparse QA-only Git checkout, presently
unallocated. Its source/tree, ZIP path/size/hash, embedded metadata digest, external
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
provider must retain the original `663989181ec0cd4b` tree and supply the separate
`f3518dadbbf2a045` tree with the root-reviewed derivation receipt. The adapter
performs no derivation, folder alias or Cargo fallback. Original metadata and the
external payload manifest are pinned and retained by allocation; a passed qualification reports actual hashes/tool
versions and Chromium `ldd` libraries. That is prerequisite qualification, not a
claim that a browser, spellchecker or app function has run.

## Validation and limitations

`admin_test.py` is pure contract/file-fixture QA. It never performs a checkout,
install, app build, live network request, workflow dispatch or app/browser start.
Cache fixtures are deliberately synthetic and confer no real resource acceptance.
`node --check prerequisites.mjs` validates syntax only. Linux process behavior,
actual first-step clock/setup timing, apt/Playwright installation, full valid
cache provenance/derivation, Node/pnpm/C2 build, both real consumers and official uploaded
artifact review all remain pending. No native Windows/Linux/macOS test is claimed.

No main/tag/release writes, product-file edits, shared browser/CUA sessions or
recordings are part of this administrative preparation.

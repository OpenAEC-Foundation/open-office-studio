# Disabled Database frontend/root-route proposal

Application C stays exactly `7d34e682694dd5c9f4afaf525abd1627863e9883`, tree
`5a2a8a1008183a8c88ad7f7fcdbfba9fd211f064`, version 2026.48.2.
This QA-only proposal is separate from C and from the completed six hosted proofs
on `8d1abfc16bb9457cb5286b128f544170b60c7128`. No Database build or browser run
has been started. Both request templates have executionApproved=false, qaCommit=null
and no active deadline. Root review/allocation is still required.

## One proposed build, then conditional browser test

Maximum proposed allocation: 15 minutes total, one local frontend build and one
conditional headless browser run, including own cleanup. No native app/CI, live
feedback POST, automatic retry, six-frontend repetition or product/workflow edit.
The authoritative Database prefix is `/`, with default Vite base `/`. It is not
`/office/` and no invented `/database/` route is used.

The producer follows the unmodified official package recipe in this order:

1. `node scripts/kopieer-licenties.mjs --database` (official pre-step).
2. Existing local TypeScript CLI, `--noEmit`.
3. Existing local Vite CLI, `build --config apps/database-studio/vite.config.ts`.
4. `node scripts/controleer-database-bundel.mjs` unchanged.

The checker hardcodes `apps/database-studio/dist`, so the producer requires that
owned output to be absent and uses the actual default output instead of adapting
the checker. It never deletes/reuses old outputs. All stdout/stderr and command
exit statuses are retained. A failed step stops the recipe; no browser follows.

## Identity and receipt contract

The new schema-2 receipt binds C's package/config/index/main/checker/license-script/
lock/version canonical hashes, actual working bytes (CRLF-only difference allowed),
all four actual commands and full output inventory. Source is checked before and
after, including failure finalization. Application C must be a clean exact HEAD.

Producer identity is **the separately reviewed QA commit Q**, not a borrowed hash
of C's unexecuted writer-proefbuild helper. The actual executed producer and module
bytes must exactly match Q; the receipt records their actual SHA256. Other QA files
are explicitly verified copies, not all claimed to have executed in the producer.
Root fills the finalized Q/file hashes into fresh request copies after review.

To keep the application workspace at C, copy the six actual QA module files from
their Q Git blobs to an ignored `.local/db-qa-Q/` directory. Do not run a dirty Q
worktree as though it were application C. Requests require exact hashes, a fresh
deadline and unique artifact/browser directories. No application helper is modified.

## Consumer delta and minimum test

`office-contracts.mjs` is the byte-identical existing six-frontend contract from
8d1abfc1. A small wrapper replaces only the Database receipt verifier. The Database
consumer accepts root-absolute `/assets/...` and relative local entry resources
only when each is in the actual receipt inventory; external, unknown and dev
resources fail. There is no relative-only `/office/` assertion for Database.

`run-database.mjs` derives from the actually executed second Suite driver; exact
old/new fragments and hashes are in `driver-delta.json`. It is DB-only, records
route `/`, Q/actual driver hash and observed runtime browser version, and retains
the existing all-request intercept/no-Tauri/static production serving. No Writer
or Presentation case runs. New UI assertions are:

- one actual Database feedback button and exact product/version/host-OS browser context;
- open/focus, fill a synthetic draft, cancel, no POST, focus return and retained draft;
- reopen, native field word deletion, one locally fulfilled mock private POST;
- exact allowlisted payload/private receipt and no attachment/GitHub/public fallback;
- owned browser/server cleanup; no backend/storage privacy claim from a mock.

The same allocationStartEpochMs/deadlineEpochMs is required for both phases;
the span cannot exceed 900 seconds and the producer receipt must match it exactly.
The external supervisor records its own PID and only the PID/tree from its spawn.
It pins its own reviewed bytes, then launches the producer or consumer as a child.
Every Git/source/QA check, build, inventory and browser finalization is therefore
inside that separately killable child, not before the supervisor's clock. Both
children refuse direct unsupervised invocation and bind the actual parent PID.

Producer steps reserve 120 seconds, the consumer requests cleanup 10 seconds
before the shared deadline, and the external supervisor stops only its own child
tree 5 seconds before that deadline. Timeout status is written before termination;
stdout/stderr and kill-result bytes are retained. A second independent controller
timer forces controller exit at the absolute deadline even if a child's finally
or exit observation hangs. At timeout the controller exits explicitly after its
receipt rather than relying on idle handles. Unknown resource cleanup remains an
explicit limitation, never PASS. Each phase receipt and allocation cannot be
overwritten; the second phase must reuse the original epochs and Q identity.

## Review correction and preparation checks

The unexecuted prior Q 8d520188 contained four actual mojibake sequences
U+00C3/U+201A/U+00C2/U+00B7 from accidental cp1252 re-decoding. Product C and the
six successfully executed original Office driver use U+00B7 correctly. This
revision reconstructs the DB driver from the original immutable UTF-8 bytes and
uses explicit JavaScript \u00b7 escapes; neither C nor the six proofs changes.
The actual context-expression test evaluates that driver expression against an
independent expected context string and rejects those mojibake codepoints.

Fifteen checks PASS: eleven synthetic receipt/HTML/context guards and four
supervisor checks. The supervisor checks actually run tiny owned Node processes,
including a parent with a hanging finally and a grandchild writing a pulse file.
The timeout terminates that own tree, the pulse stops and the grandchild PID is
absent. Original child success/failure/stdout/stderr and budget-uplift rejection
are checked. Eight node --check parser checks PASS. No Database frontend, browser,
Office engine or native app is executed by these QA checks.

After root review and a fresh bounded allocation (not now), copy all six module
blobs from the final Q and fill one shared start/deadline plus unique supervisor
directory in both fresh requests. Enable only the reviewed exact request copies:

```text
node <copied-Q>/supervisor.mjs build <enabled-build-request.json> <exact-request-sha256>
# Only after schema-2 producer/checker/full inventory/source gates PASS:
node <copied-Q>/supervisor.mjs browser <enabled-browser-request.json> <exact-request-sha256>
```

Native Database builds already reported by other owners are not borrowed as
browser or native functional acceptance. The six existing frontend builds/proofs
remain unchanged; this proposal grants no main/tag/release/publication action.

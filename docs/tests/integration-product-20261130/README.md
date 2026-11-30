# Product combination — 30 November 2026

This intake follows historical QA snapshot `70ba499c`. Main remains
`55f303a170221ff518917cf0129149d9de842b42`; this work changes only the integration
branch. Version stays **2026.48.2**, without tagging or publishing a release.

## Included product changes

- **#397:** shared feedback button in Suite and the standalone shells, including
  the separate Database entry. JSON goes only to `/api/private-feedback`.
  No attachments, automatic GitHub issue, issue-link receipt or public fallback.
  A fresh acknowledgement requires the private receipt contract; a duplicate
  receipt is reported separately. Contact details are manually entered.
- **#398:** Writer queues word deletion explicitly, preserving held input,
  replay, selection, table boundaries and ordinary character deletion.
- **#399:** Presentation uses a word boundary for the platform's word-delete
  shortcut, retaining existing selection, history and snapshot paths.

Original product commits: #398 `142a1568`, #399 `0c2e1c6c`, and #397
`2d191934` → `fadfdf93` → canonical private tests `4e08f4d9`.
During the test-only cherry-pick, the private test file was added directly from
the final source snapshot because its old public predecessor was a QA-only file.
Its staged blob is identical to `4e08f4d9`; no old public test implementation is
substituted. `source-intake.json` binds all **25 product/test files** and **199
new proof files** to their original Git blobs and modes.

The three independent review receipts are retained verbatim in `reviews/`.
Earlier public-feedback evidence and failed browser/preflight runs remain
historical. Their successful cases are not relabelled as private-route evidence.
Development browser tests with documented CRLF-only source equivalence are not
canonical packaged/native acceptance.

## Local combination checks

- 61 focused tests passed together; whole-project TypeScript passed.
- Full Vitest: **3,848 passed, 0 failed, 7 skipped** out of 3,855 tests. Four
  Apache POI encryption corpus cases and three Access/VBA corpus cases were
  skipped because the optional local corpus was absent. Their conditional tests
  are unchanged from main; these skips are not passes.
- Python: **57 passed, 1 skipped** out of 58; Linux `shared-mime-info` is absent
  on this Windows host. Linux CI remains responsible for that check.
- Engine save/reopen checks passed; ten command checks passed.
- Office/Database version consistency and nine feedback locales passed (23
  previously prepared locale-directory warnings remain explicit).
- Original-source blob/mode preservation, product allowlist and whitespace checks
  are recorded separately. Actual CI/package/source identities must bind this
  frozen candidate commit, not a moving branch name.

## Required platform gates

The existing Desktop, Database and standalone-example CI workflows are the next
checks on this one candidate. Windows, Linux and macOS packages may be consumed
independently as soon as their own source/version/file identities are qualified.
Build success does not imply native functional acceptance. No later fixes enter
this round without a new pin and the necessary checks.

The prepared production `/office/` browser harness requires a build receipt,
same source/tree/version and no Tauri bridge. Feedback tests intercept all
outbound submissions; no real feedback or GitHub issue is sent. Native and hosted
results for this new combination are still open at this source freeze.

## Other evidence and remaining work

- #388 is already fixed in main. The bounded Windows native test on **55f303a1**
  passed in run `46385558367`: single/bulk manual break replacement, pane-open
  Undo/Redo, exact saved XML, normal full exit and fresh-process reopen. This is
  an unsigned CI package, not signed-release acceptance, and does not certify
  this newer combination. The earlier Save As failure and unknown cause remain.
- Feedback is first reviewed in Feedback Studio. Open and closed duplicate issues
  must be read before manually updating a matching issue or deliberately creating
  a new one. The current dashboard has no demonstrated existing-issue append/link
  API; that workflow remains manual. No backend/deployment change or live private
  storage test was performed.
- #381 production integration and other target architectures remain separate;
  private Linux proof is not a production runtime pin. #375 needs a qualified
  persistent Ubuntu host. #366 still needs the original document or exact setup.
- Mac save research is separate on producer `008ce44c` / source `c5138fb4`.
  Run `46384495839` passed compilation and was still building the signed research
  package when this source collection was recorded. No native save result is
  inferred from compilation. Earlier failures remain unchanged.

The earlier `integration-intake-20261130` verifier describes the documentation-only
snapshot **70ba499c**, whose application was unchanged from main. It should be run
at that historical snapshot. This later product combination has its own verifier
and validation; the earlier application-equivalence claim is not extended to it.

Main merge, direct main push, tags and publication remain outside this task.

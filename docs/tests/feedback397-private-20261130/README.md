# #397: private review inbox

This is the **current** feedback scope. It supersedes the public-route prototype
in `../feedback397-20261130`; those historical source commits, reports and
original bytes remain unchanged. No prototype was merged or released by this
owner.

Base: `55f303a170221ff518917cf0129149d9de842b42` / version 2026.48.2.
Private application delta: `fadfdf93365ac490720bf4ab3729fb30ae7e8f12`.
Canonical application + updated contract tests:
`4e08f4d9e69e82a3439fab2c794b9d4200ef47ed`.
Only `src/feedback/service.test.ts` changes between the latter two commits;
their canonical application blobs are identical. Executed Windows working
files include CRLF differences from canonical Git LF; raw hashes and strict
CRLF-only equivalence are recorded per file. This is not signed package
byte-identity evidence. The private tests are now
committed, rather than relying on working-tree changes. `proof.json` binds
the canonical files, actual browser source and raw reports.

## Current behavior

All seven shells use the same small feedback form; Database keeps its separate
entry point and does not import the Suite shell. The application sends only
allowlisted JSON fields to the explicit **`/api/private-feedback`** route.
It supplies the official `open-office-studio` ID and actual product/version/
coarse platform; contact details are optional manual inputs, with no profile
prefill. There is no attachment/file picker, screenshot capture, public endpoint
fallback, GitHub issue action or issue URL in the receipt. No document, filename,
path or document content is automatically collected.

The notice explains private review first, then possible publication of relevant
details in GitHub only after human review. A successful response must explicitly
acknowledge `visibility: private` and contain no issue or image keys. A response
that looks like the old public contract is uncertain; it cannot generate a
success notice or expose its issue URL. HTTP 409 is shown only as **already
received/no new copy**, without claiming new private persistence. Offline,
validation and rate-limit states retain the draft for an explicit attempt;
network/server/cancel/timeout/invalid-receipt uncertainty blocks retry. No
automatic resend or public fallback. The 20-second timeout includes receipt
body parsing. Draft retention is in component memory, not across page reloads;
starting a new message explicitly clears it.

The native CSP remains restricted to the same exact Feedback Studio origin.
No admin key, GitHub credential, backend code, database migration or deployment
is part of this change. The admin `app_repos` mapping is not required for private
storage; it matters only to a later explicit admin issue-creation action.

## Primary contract and review workflow

Read-only source was pinned to Feedback Studio
`d1f7b889cc2ad14f6912f0908ac58cadad2621e6`:

- [Private route](https://github.com/OpenAEC-Foundation/open-feedback-studio/blob/d1f7b889cc2ad14f6912f0908ac58cadad2621e6/functions/api/private-feedback.ts),
  blob `721f31aef425edfded0a4c79a46b6c4582f69baf`, calls
  `handlePost(request, env, true)`.
- [Receiver](https://github.com/OpenAEC-Foundation/open-feedback-studio/blob/d1f7b889cc2ad14f6912f0908ac58cadad2621e6/functions/api/feedback.ts),
  blob `473f4dc6d5c7dd84931d0f14d11a28d8eaaa17e1`: private submissions reject
  images, bypass automatic repository/token/issue creation and return a private
  acknowledgement. The shared duplicate check does not prove a new private row.
- Dashboard API `src/api.ts` blob `9cb90e1d05a64a4e43a7620ee9db8816050b06f4`
  exposes authenticated status updates and `action: create_issue` for a new
  issue, not append/link to a chosen existing issue. `FeedbackRow.tsx` blob
  `de89a312597fe121dc98e708dc40355d08f92d37` presents an existing stored link or
  a new-issue button. This is a source review, not a live admin session.

The concrete manual triage procedure is in [review-workflow.md](review-workflow.md).
No dashboard append/link integration is claimed or implemented. No live request
was submitted to prove storage or backend deployment. Turnstile/deployment
policy and actual private persistence remain untested under the no-live-POST
constraint.

The original Blueprint API contract and license were read in the earlier
intake. This remains original Office service/UI code using its existing modal;
no CC-BY-SA component/template/design archive was copied. The private receiver
contract intentionally replaces the earlier Blueprint public-submission policy.

## Checks and limits

- 24 canonical service regressions PASS: private-only endpoint/JSON allowlist,
  optional explicit contact, suppression of legacy image/document/admin fields,
  private receipt, distinct 409, wrong/public/issue/image receipt rejection,
  400/403/404/413/429/5xx/network, offline/cancel and complete 20-second timeout.
- Whole-project TypeScript `--noEmit` PASS at canonical `4e08f4d9`.
- Nine feedback locale files × 23 keys PASS; 23 pre-existing prepared-language
  directory warnings. Actual UI language checks cover English and Dutch.
- Actual Windows-hosted headless Chromium tests use the seven real Vite shells
  and a Dutch 800×600 form. Every non-local request is intercepted or blocked;
  only private mock requests are accepted by the driver. `proof.json` lists
  exact individual results and screenshot hashes.
- The first private test stopped before any UI case or feedback request on a
  20-second page-load timeout during Vite dependency scanning. Its original
  report and executed helper remain retained. A QA-only preflight now scopes
  dependency scanning to the actual `index.html`, awaits scan completion and
  allows optimization before crawl completion. Functional UI checks keep the
  same 20-second bounds; no product behavior or acceptance criterion is changed.

| Platform/route | Acceptance |
| --- | --- |
| Windows-hosted Chromium / actual Vite shells | Bounded mocked checks in proof |
| Windows native / Linux native / macOS native | NOT RUN |
| Actual hosted `/office/` deployment/sandbox | NOT RUN |
| Live private storage / deployment policy | NOT RUN; no test POST |
| Dashboard publication or existing-issue append/link | NOT EXECUTED |

The earlier public 18-unit/24-browser evidence is historical, not private-route
acceptance. No native package, build or release claim is inferred. #397 remains
open for exact-code review and later integration, with main/tag/releases intact.

## Replay and safe stop

```sh
node node_modules/vitest/vitest.mjs run --config qa/feedback/vitest.config.ts
node qa/feedback-private/run-shells.mjs writer
node qa/feedback-private/browser.mjs office nl
node scripts/controleer-i18n.mjs --ns feedback
```

Each shell runs in a fresh process/profile with a private Vite cache. Valid
existing results should be reused until a relevant change invalidates them.
All requests remain mocked/blocked. Retained gzip reports preserve original
JSON bytes; no failed result is rewritten green. Browser/context/server close
promises completed and own Node processes exited. No native app/host, CI build,
Computer Use or recording session was started; shared processes were untouched.

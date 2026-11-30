# #397: in-app feedback, ready for source review

**Historical public-route prototype.** The explicit follow-up replaces it with
private review-inbox delivery, no attachments and no public GitHub fallback.
See [the current private-route report](../feedback397-private-20261130/README.md).
The original commits, results and retained proof bytes below remain historical.

Application baseline `55f303a170221ff518917cf0129149d9de842b42`, version
2026.48.2. Pure product commit: **`2d191934376b9a61500e4895dcf377a97b5529ce`**.
The separate QA commit adds tests/evidence only. Issue [#397](https://github.com/OpenAEC-Foundation/open-office-studio/issues/397)
remains open for review and a later integration round. No main, tag, release,
runtime pin, app build or native-host changes.

## Behavior and scope

One feedback control in the shared title bar serves Suite, Writer,
Spreadsheet, Presentation, Email and Notition. Database imports that same small
control in its independent shell; an actual browser check confirms it does not
load `OfficeStudio.tsx`. The existing modal supplies focus containment, Escape,
focus restoration and light/Forge styling.

The form sends the category, user title/description, product/version/coarse
platform, and explicitly selected optional contact/images. No automatic
document, filename, path or screenshot capture. Message/contact validation runs
before fetch. Images are opt-in, supported MIME types only, at most three and
one MiB total; invalid selections are removable. The user sees that the message
and selected images can be public. Contact fields are not placed in a fallback
issue body.

HTTP 200/201 with a valid receipt and 409 are received states; an issue link is
shown only when the returned URL names this repository. 400/403/413 are rejected
input; 429 preserves the draft for a later explicit attempt. A network/5xx,
cancelled request, bad receipt or 20-second timeout may follow storage: these
are **uncertain**, keep the draft and block retry/fallback until the user
explicitly starts a new blank message. Unlike the consulted template, network
failure is not assumed to prove non-delivery. The 20-second bound includes
response-body parsing. Only an offline preflight proves unsent delivery and
offers the explicit prefilled GitHub form. The form never submits an issue by
itself. There is no automatic retry and rapid repeated Enter sends once.

Both native base CSPs gain only
`https://open-feedback-studio.pages.dev` in `connect-src`; all other JSON fields
are unchanged. Fifteen generated standalone/platform configurations were read
through the real config function and inherit that base. This is a source/config
check, not native runtime validation.

## Contract, identity and license

Consulted primary sources:

- [Blueprint feedback API/UI contract](https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/blob/2eb8a958bbfe864dea81237e8890cf2405620b7d/web/react/src/feedback-studio.tsx),
  blob `5f8bdb99ee101c2c6c1d498b03078bb88ec13a9f`.
- [Blueprint template service](https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/blob/2eb8a958bbfe864dea81237e8890cf2405620b7d/style-book/project-templates/Tauri%2BReact/src/components/feedback/feedbackService.ts)
  blob `eeb89f7a7e0de37428e3580927aef6fdfc2723e2`, and its configuration
  blob `9578d99aa00caa5d05708587235570ed9c8894d9`.
- [Blueprint license](https://github.com/OpenAEC-Foundation/OpenAEC-Blueprint/blob/2eb8a958bbfe864dea81237e8890cf2405620b7d/LICENSE)
  is CC-BY-SA-4.0. This implementation uses the API contract and new Office
  service/UI code; no Blueprint source, component/template CSS, design archive,
  icons or license text was copied into this Apache repository.
- The official Installer [catalogue](https://github.com/OpenAEC-Foundation/openaec-installer/blob/main/src/data/catalog.ts)
  was read as exact blob `4b58be99590eda6867cddcb7d14d42dcf2c36cc8`:
  `open-office-studio` → `OpenAEC-Foundation/open-office-studio`. Its Office
  entry explicitly covers the standalone products. Their own names appear in
  the message; the Blueprint placeholder app ID is never used.
- Feedback Studio [receiver](https://github.com/OpenAEC-Foundation/open-feedback-studio/blob/d1f7b889cc2ad14f6912f0908ac58cadad2621e6/functions/api/feedback.ts)
  blob `473f4dc6d5c7dd84931d0f14d11a28d8eaaa17e1`, and
  [app-repos API](https://github.com/OpenAEC-Foundation/open-feedback-studio/blob/d1f7b889cc2ad14f6912f0908ac58cadad2621e6/functions/api/app-repos.ts)
  blob `96575b34d91521a7bd538475bad5d2e42c9a6296`.

`app_repos` is admin-only. **The live enabled mapping/anti-bot deployment has
not been verified**, no admin credentials were used or bundled, and no real
feedback was submitted. A receipt without an issue URL is presented honestly;
actual delivery/issue creation is not claimed by the mock tests.

## Verification

- 18 executable service tests PASS. They inspect actual fetch requests and
  multipart bodies, validation boundaries, reply classifications, malicious
  issue URLs, offline/cancel behavior and the full fetch/body timeout.
- 24 actual browser subcases PASS across the seven real Vite shells, with all
  non-local requests intercepted or aborted. They cover pointer/keyboard,
  autofocus/Tab/Shift+Tab/Escape, draft retention, light/Forge, error/explicit
  retry, duplicate-Enter prevention, uncertain close/reopen, 409, in-flight
  cancellation, product/version/platform context, Dutch labels, actual file
  picker limits and a scrollable 800×600 form with visible footer.
- Whole-project `tsc --noEmit` PASS at the product commit, with no output and
  exit 0. No app packaging/build was run.
- Nine locale files × 29 source keys pass the existing i18n checker. Its 23
  warnings name pre-existing prepared language directories. English/Dutch were
  exercised in the browser; other locale runtimes were not exercised.
- Five original screenshots were visually inspected (light, Forge, mock
  receipt, independent Database, Dutch/narrow viewport).
- Issue labels `algemeen`, `enhancement`, `ui` read back correctly; the issue
  label workflow run `46380806128` succeeded.

Two original multi-server diagnostic runs remain **FAIL**: the Office run
completed all nine Office cases before Writer navigation timed out; another
completed Spreadsheet before Presentation navigation timed out. Neither reached
the next shell's feedback control. The load-event guard changed to actual
DOMContentLoaded/control gating, but another multi-server timeout still
occurred. Targeted subsequent Writer/Presentation/Email/Notition/Database probes
used fresh Node/Vite processes and passed. No exact Vite timeout cause is
claimed, and failed whole-run states are not rewritten green. The original
executed helper and all eight raw reports are retained; source stayed identical.

| Platform/route | Result |
| --- | --- |
| Windows-hosted headless Chromium, actual Vite `/` shells | Bounded checks above |
| Windows native WebView2 | NOT RUN |
| Linux native/WebKitGTK | NOT RUN |
| macOS native/WKWebView | NOT RUN |
| Actual hosted `/office/` distribution/sandbox | NOT RUN |
| Native external GitHub-form/link opening | NOT RUN |
| Live feedback delivery/backend mapping | NOT RUN; intentionally no test POST |

## Evidence, replay and cleanup

`proof.json` binds the exact source, raw evidence and helper hashes.
`retained/*.json.gz` losslessly preserve original reports, including failures;
the images are original PNG bytes. `qa/feedback/retain.mjs` checks readback,
gzip round trips, reports, the exact CSP delta and config inheritance without
starting an app.

```sh
node node_modules/vitest/vitest.mjs run --config qa/feedback/vitest.config.ts
node qa/feedback/run-shells.mjs writer
node qa/feedback/form-edge-browser.mjs
node scripts/controleer-i18n.mjs --ns feedback
```

The shell runner uses a separate Node/Vite process per variant. Passing no
variant runs all seven; existing valid results should be reused until relevant
code changes justify repetition. All requests remain mocked/blocked.

All own browser/context/Vite close promises completed and the test Node
processes exited. No local native app, CI host, Computer Use or screen-recording
session was started; no shared process was terminated. The ignored dependency
junction and private original test/source metadata remain for replay. Main,
published assets and the earlier #366 evidence remain untouched.

# Manual Presentation443 production-browser parent

This QA-only branch controls fixed APP `b214cc9fb7554954a385b8e69cdcb694eea51b2a` / tree `fa11de220d3207aaaaea4d999ade62932101f1d6`. APP is checked out at `.local/app`; this independently pinned QA branch is checked out at `.local/control`. The original main is `e482327ef97da7eded8a8ae98698a02f729b9abe`. `app-inputs.json` binds all fourteen changes (twelve Presentation inputs, two independent CalDAV inputs). QA may change only the existing workflow and the two new QA folders. Both full trees, clean checkouts, package/lock/builder equality, canonical module hashes and actual checkout bytes are qualified before/after commands and both routes.

`office-tab-focus.yml` is already registered. Its original path filters and normal browser job steps are retained verbatim; only its manual opt-in purpose gate is added. Normal PR runs and default manual runs retain their behavior. The private lane is manual-only, `layout_private_qa=false` by default, purpose `presentation443`, exact actor/ref/attempt1/day/source/tree/nonce/request hash. Root alone supplies fresh authority and dispatches. `request.disabled.json` grants no authority. Unknown inputs/purposes/refs/actors fail before checkout. No release, main, native app, OS clipboard, publication or security-setting authority exists here.

The first step embeds `authority.mjs` verbatim before checkout. One original 35-minute work clock, 5-minute cleanup and 3-minute upload reserve must fit within the 45-minute job and before 2026-12-15 13:50UTC; all input must fit before 13:40UTC. Queue allowance is at most five minutes. Install, offline QA materialization from the same frozen dependency store, Chromium installation, both normal APP production builds and route children use the unchanged reviewed own-child supervisor. No phase/route resets that first clock. Each route child is capped at six minutes, with one <=5-minute consumer input budget and cleanup reserve. Root/hosted routes never run after a prior failure. Process-group timeout cleanup is scoped to the child created by this supervisor; it is not evidence that arbitrary unowned/shared processes are absent.

CLI after root-reviewed allocation:

```
node qa/presentation-layout-round-20261215/run.mjs --run ABSOLUTE_APP_ROOT
```

The workflow calls `qualify.mjs`, fixed `command.mjs` kinds and then this explicit entry. `LAYOUT_REQUEST_BASE64`, `LAYOUT_REQUEST_SHA256`, `LAYOUT_PURPOSE` and the exclusive first-step allocation file are required. No arbitrary command argv or app source is accepted.

For each of `/` and `/office/`, the ordinary unchanged public `scripts/writer-proefbuild.mjs` builds exactly once. `verifyBuildReceipt({cwd,outDir,receiptPath,route})` runs before and after the case, including failure cleanup. Actual production files are served only from receipt inventory with per-response hash verification. Vite and Playwright named/default export shape is qualified passively before any server/browser; actual entry hashes and chosen export paths are retained. The isolated headless Chromium context has service workers blocked, own-origin HTTP only and all WebSockets denied before any page. Parent guards remain last even when the consumer installs its guards. Attempts/errors and original stack traces remain in reports.

The import-only Presentation consumer retains nine first-saved PPTX checkpoints and two PNGs, real title edit → same-layout no-op → one-slide layout → Undo/Undo/Redo/Redo → fresh-context reopen. Its successor closes three peer findings: fixture-to-baseline complete sourcefloor, title-only XML change, complete Relationships XML with only the chosen Target masked, and input guards before/after every actual action (including each choose key). It also uses explicit native Chromium textarea start navigation per platform. This does not claim native Windows/Linux/macOS application or physical HID acceptance. The old ef9 source/failed mutant observations remain historical; product2787 and combined APP remain unchanged.

Validation here is pure Node/helper/oracle/temp-Git only. No frontend build, browser, server, clipboard, CI job or app was started. Actual UI selectors, serialization strictness, route timing and platform acceptance remain NOT_RUN until the root dispatches a separately reviewed immutable QA pin. No fallback/relaxation is implemented if strict package preservation fails.

Reproduce local pure checks:

```
node --test qa/presentation-layout-round-20261215/contract.checks.mjs qa/presentation-layout-round-20261215/build-options.checks.mjs qa/presentation-layout-history-20261215/contract.checks.mjs
```

`make-workflow.py` regenerates the normal workflow bytes from the frozen main and appends only the private lane. `make-manifest.mjs` inventories all parent and consumer files plus the workflow, excluding only its own manifest/results. The source pin is always distinct from the QA commit; build success alone is never functional acceptance.

## Reviewed refit assembly

This separate private branch binds the exact title-refit QA child14d38d3e and new caseSHA33fb9db7. APPb214/treefa11 and all input/history/lifecycle/budget criteria remain fixed. Only the private ref, case pin and bounded fetchdepth16 replace the earlier controller values; both canonical authority embeddings remain byte-identical to their module. The exact APP/QA BASE distances are qualified before dispatch. Original failures and all older receipts remain historical. The new child and controller still require independent review and a fresh root allocation; no automatic execution or main/release authority.

The whole-round entry is adapted from exact feature-parent632ef946/entrySHA10747264 (independent closure must be confirmed before execution). Only fixed layout paths, receipt/owner labels and the original two-route12-minute floor differ. Original35+5+3 clock stays fixed; inner6-minute routes finish at least10seconds before workEnd. Global timeout/cleanup failure stays FAIL. A detached POSIX group kill alone is not represented as universal browser-descendant cleanup. No current source authorizes dispatch; root still requires independent case/controller review.

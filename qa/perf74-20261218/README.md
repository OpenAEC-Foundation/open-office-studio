# #74 — fixed large-workbook probe, 18 December 2026

Private QA only. The integration coordinator alone can issue a reviewed request
to `rekenbladmatrix.yml` using purpose `perf74`, `request_base64` and
`request_sha256` over the decoded JSON bytes. Fill the disabled template with
the exact QA commit, tree, review receipt, fresh 32-hex nonce, approval and UTC
second timestamps. Latest start is issue +5 minutes, work ends at +29 minutes
(by 14:10Z), cleanup at +32 and upload at +35. The public matrix stays separate.
Run the pure checks with `node --test qa/perf74-20261218/contract.test.mjs`.

The application checkout stays at PR454 `5ceb85f2`. One ordinary hosted build
uses `writer-proefbuild.mjs` and its inventory checks before and after the
measurement. The workbook is the existing Python-generated 3,000,000-number
reference. An isolated headless Chromium at 1366×900 opens the real `/office/`
route, with default CPU speed. No screenshots, clipboard, private app API or
production data. Stop below 8 GiB headroom on host or memory cgroup before
heavy stages. The small preflight and each reopen use new browser contexts.
The private supervisor is the exact blob `8801413734e2a82f64bd02cae9a550aaccd3a443`
from `6dedc77d`. A timeout or forced cleanup does not establish a normal exit.

## Read the report

- Edit 0 verifies keyboard, Ctrl+S download and fresh reopen of a tiny file.
- Edit 1 starts immediately before file assignment. Grid appearance is recorded
  separately. `typedMs` is the first confirmed input in the A1 formula field,
  provisional until Enter changes the tab, A2 shows the expected value, and
  selecting A1 again returns 7401. `readbackMs` includes those checks. This
  is an observed upper bound, not paint latency. No fixed wait before editing.
- Twelve 120 px alternating wheel gestures must change scrollTop and the
  actual first row header. Per-gesture times include Playwright observation.
  Frame intervals use requestAnimationFrame over the full sequence including
  180 ms rests. These measure callback cadence, not display refresh or FPS.
- Edit 2 overwrites A1 with 7402 on the already dirty sheet. The keyboard
  interval through the Enter move to A2 is `commitAndAdvanceMs`. The final
  downloaded file must reopen with 7402. This only tests the edited cell.
- Each second the observer sums VmRSS for readable processes in the private
  browser CDP inventory. Shared pages can be counted more than once, and
  samples can miss short peaks. No equivalence to the Node process budget.

Any failure leaves the last report and supervisor receipts available for audit.
Only small proof files and the preflight download are uploaded. Reported
times apply to this runner and input, not all platforms or native applications.

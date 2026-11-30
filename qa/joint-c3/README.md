# Closed C3 joint browser administration

This separate QA branch derives from the retained C2 administration `0902f087`.
All files under `qa/joint-c2` and its disabled workflow remain unchanged. No C2
build or browser result is promoted to C3. The required future build is one new
Suite production frontend for source `9a9bdbab` / tree `10d9689f`, version 2026.48.2.

The exact producer is `1ae258fb` (manifest `768e9335…`), and the exact default
template consumer is `b6eb651b` (manifest `a5adc6ec…`). Canonical Git hashes for
12 application, 22 producer and 13 consumer inputs are recorded in
`source-bindings.json`. The consumer's existing request key `c2` is its unchanged
external protocol: its actual source/tree and complete expected envelope are
dynamically bound to C3. The exact envelope scope is
`Separate reviewed QA producer; exact C3 Suite frontend only`.

Only `.github/workflows/office-tab-focus.yml` on
`codex/joint-c3-browser-admin-20261130` is the intended registered manual entry.
The separate `joint-c3-browser-admin.yml` remains unconditionally disabled.
The registered entry requires the sole manual actor, attempt 1, matching
WORKFLOW_SHA/GITHUB_SHA/admin source, a fresh nonce and absolute root authority
**before** creating the original clock or running any checkout. Unknown or
changed producer identity stops before that clock. Request, cache and review
approvals remain false; nonce, authority and admin source/review fields remain
null. This preparation is not a dispatch or allocation.

The one existing producer supervisor retains the original joint20 clock:
work +17 minutes, cleanup +19, upload +20; shared phase caps 6/4/6/1 minutes.
Both consumers use its same Suite output, build receipt and complete envelope.
There is no second Suite builder or consumer budget reset. Proof artifact names
and the default-template consumer output are C3-specific. Complete output and
proof uploads have separate guards against the same original deadline.

The exact original 11,366,529-byte provider ZIP, its 110 payloads, full licenses,
manifest and historical `48b77a75…` EOL receipt remain unchanged. The three actual
C3 canonical Rust inputs are byte-identical to those bound by that historical
receipt, independently recorded in `c3-cache-source-binding.json`. The original
receipt retains its original C2 source identity. The runtime derivation separately
requires the current exact C3 HEAD/tree, original canonical/CRLF hashes and
production source fingerprint before its same six exclusive copies. This is
cache-location reuse with explicit provenance, not a new compilation or a
reproducible-compiler claim. No real cache transfer or derivation occurred here.

No apt/sudo, `--with-deps`, Cargo fallback, application source mutation or new
builder is introduced. The existing offline font/dictionary checks, Chromium
library check, exact shallow fetch, owned-process supervision, network guards,
two consumers and final audit remain mandatory. No main/tag/release write,
download, build, browser, native host, CI dispatch or capture was performed.

Pure checks: `python -B qa/joint-c3/admin_test.py` and
`node --test qa/joint-c3/derive-cache.test.mjs`. Positive request fixtures use
synthetic authority; they authorize nothing. The unknown-producer negative and
actual inline-gate AST checks preserve the closed preparation boundary. Runtime
Linux prerequisites, timings, actual build/consumer behavior, owned cleanup and
artifact retention remain to be observed only after root review and allocation.

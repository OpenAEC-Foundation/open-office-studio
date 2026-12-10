# Public CDP transport correction

Allocation1 A stopped before paste: Playwright inspector response-body cache evicted the 24,561,040-byte edit WASM; the 4,372,978-byte layout WASM was actually hashed. B was not started. Browser/server closure and owned-child exit are recorded. Original failure retained.

A synthetic 24,563,803-byte loopback-only transport probe reproduced this without Office. A separate CDP buffer does not enlarge Playwright's own observer cache, so that approach was rejected. The narrow replacement reads actual Network response bodies in its own public CDP page and dedicated-worker sessions, each configured before input with 64MiB total/32MiB resource buffers. No interception, refetch, fulfilment, app setter or supplied response. Worker preflight is resumed after its observer is configured; observer detaches before timed paste. Exact expected URL/status/role/hash/size and original clock/data/history guards remain required.

The sole authorized 90s synthetic preflight completed in 2.8s on Chromium151.0.7922.34: page and worker actual 24.56MB body hashes PASS; wrong hash and missing response refused. Browser/server closed and owned-child exit observed. 19 existing guard checks PASS. This is TRANSPORT QA ONLY, not app/core/performance acceptance. Allocation1 is closed. No fresh app run until independent review and a new root allocation.

Protocol: https://chromedevtools.github.io/devtools-protocol/tot/Network/ .

The separately authorized public-CDP follow-up completed at13:27:03Z in2.85s (owned PID23892). Exact startup receipts show worker Network.enable and resume succeeded; autoattach disabled and own observer session detached in all four cases, before subsequent input. Same startup instrumentation applies to A/B; no open-speed claim. Allocation1 remains closed.

Peer follow-up: stop now requires zero observer errors, autoAttachDisabled and sessionDetached, plus every recorded startup worker networkEnabled and resumed, AFTER awaited observer.stop. A pure test executes the actual AST stop method with a worker attached during stop and resumed=false: input is refused. 20 pure/owned-child guards PASS; no additional browser probe or app run. Historical CHANGES_REQUIRED retained.

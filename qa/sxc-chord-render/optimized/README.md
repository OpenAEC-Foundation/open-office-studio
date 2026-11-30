# C3 administrative source rebind — disabled

The active proposal now targets C3 `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280` / tree `10d9689f84d53f30118a1a5f06a8dd086a5d9854` /2026.48.2. This QA ref descends directly from frozen producer89e60558. Only source bindings, disabled allocation/recipe, documentation and current receipt/status labels change. The two builders and preflight only relabel C2 to C3; their behavior is unchanged. Functional browser cases, print oracle, egress guard, split-root guard, absolute-budget helper and their tests remain byte-identical to89e60558. The disabled workflow only relabels its title/comment. The twelve application inputs were read from actual C3 Git objects; c3-rebind-checks.json records their comparison with C2. No runtime approval is implied. Root owns the new joint-admin allocation and designated27consumer `b6eb651b202c343b34f3dd06f0381e8e9fe551b0`; one C3 Suite frontend plus print bundle, no second C2 build. Previous C2 proof/audit a302017d and its joint FAIL stay separate and are not a C3 PASS.

The material below is the original89e60558 proposal/history. Its C2 references describe that historical preparation, not the current C3 applicationBasis in review-manifest.json. No workflow was registered, build/host started or broad tests repeated for this administrative rebind.

---

# #380 optimized browser/print QA â€” split-checkout proposal, disabled

This correction addresses integration's review request on proposal0beda7f3. No frontend build, browser/component execution, native host, CI dispatch or download has occurred. The existing #380 application fix,25 product tests, fixtures and historical dev/failure evidence remain unchanged.

## Explicit application and QA roles

Use two **disjoint clean checkouts**: `application/` at the actual future C2 source/tree and `qa-producer/` at the reviewed QA commit/tree. `CHORD380_APP_ROOT` is mandatory, commands run with the application working directory, and the QA root comes from the executing module location. Missing/equal/nested/swapped/dirty roots or stale application/producer pins fail before resource factories. No fallback to C1, current cwd as an inferred source, or QA's copy of application code is allowed.

The reviewed allocation pins both commits/trees, own Linux run/attempt and the split review-manifest digest. Reports additionally retain the actual workflow head/ref/job snapshot, separately from the application and QA checkout identities. These roles must not be conflated when comparing official CI metadata.

`build-app.mjs` executes and imports the existing unchanged production builder from **application/scripts/writer-proefbuild.mjs**, with `cwd=application`, explicit Office variant and `/office/`. Vite, Playwright and fflate resolve only from the application's installed node_modules. The app full-output receipt, lock and builder hash remain authoritative; a separate envelope binds variant, producer and execution/allocation metadata.

The print file is a **QA template**, not an executable browser entry. Its three import markers are checked exactly. The builder creates a private entry under application's `.local` with the two production imports resolved to **application/src/rekenblad/**. The fixed modern XLSX fixture also resolves from the C2 checkout, matching the independently pinned QA oracle bytes. Extra/dynamic/missing/mixed imports are refused. The generated entry and HTML are hashed and rechecked after compilation and during receipt consumption against the exact expected C2 imports. The component build uses the C2 Vite config/dependencies. Its output is separately inventoried; source/producer helper pins, input directory and all output files are verified independently.

## Actual optimized UI and separate print component

The runner serves optimized output through static `preview({configFile:false})`. It requires real `/office/`, no Tauri bridge, and checks every observed HTTP response against the appropriate full-output receipt; dev paths, external/unreceipted responses or changed build bytes fail. It retains the actual fixture upload, SVG ray/ellipse oracle, focus/Control/save preflight, ordinary edit/UndoRedo/download and closed-context fresh reopen. It uses no app model setters or source-dev imports.

The print component has a separate page/server/context and synthetic geometry variants. Its source is bundled at build time. The original inverse-conic/half-plane oracle,2px grid, boundary exclusions, minimum interior coverage and zero-mismatch criterion remain. This is component evidence, not native print/PDF acceptance. Three actual app downloads are independently parsed for C13, H1 marker, I1 formula/cache42 and unchanged object parts. General GIF/image appearance and SXC conversion limits remain separate.

Proof output/builds/receipts cannot alias or nest in one another or escape the application's private `.local`. Own response drain and cleanup have explicit deadlines; cleanup failures remain failures. No Windows capture/Computer Use session is opened by this Linux-only proposal.

## Disabled host recipe and validation limits

[workflow.yml.example](workflow.yml.example) is NOT registered under `.github/workflows` and its job is explicitly false. It illustrates separate app/QA checkouts and one20minute shared Linux frontend job. [recipe.disabled.json](recipe.disabled.json) lists argument arrays and prerequisites. No seven-app/native/runtime build belongs to it. Frontend cache/toolchain absence is FAIL, never predev fallback. C2 is now fixed at fe4796f778524115e3769fcb88059b0588684d52/tree51d9867740b7cafc461dd9729d336f4c52001d9b. The example binds only these app pins; approval, producer, execution and budget fields remain disabled/null. Integration reviews this exact QA pin before any registration/allocation/dispatch.

The targeted `contracts.node-test.mjs` suite uses tiny owned Git/data fixtures only: missing/mixed/stale/dirty roots, wrong/mixed print imports, changed application/producer helpers, dependency fallback, unsafe/aliasing outputs, generated-entry tampering, receipt metadata/files and cleanup deadlines. It does not import an app, build a frontend, open a browser or prove a C2 runtime result. Test-only temporary roots are verified and removed by the suite.

The first iteration found an escaped-regex error in the new QA import checker (23pass/2fail); that was fixed, with subsequent targeted checks retained separately. Final result:28pass/0fail/0skip. See contract-checks.json and syntax-checks.json for actual counts and bounds. Existing25 geometry/product checks are separate and were already independently checked by integration.

[review-manifest.json](review-manifest.json) separates canonical application inputs from producer/QA inputs. Parser and contract checks do not establish production bundling, route behavior, actual pixels/XML downloads or native/platform acceptance. Those remain for the exact allocated C2. #380 stays open.


## Final review corrections: abort-only egress and one absolute job clock

Before each application/component page is created or navigated, its browser context installs an abort-only HTTP(S) fence. Outside static-origin attempts are recorded and fail the proof even if abort succeeds; abort errors remain failures. There is no external delegate or success response mock. Both context factories block service workers. Own-origin bytes still come from the actual static output and are checked against the full receipt.

The proposed shared #380+#27 host uses one clock created by the **first workflow process, before QA or C2 checkout and dependencies**. The clock file is created exclusively, hash-bound, and never rewritten/reset by builders or consumers. The reviewed budget choice is20minutes: work stops by+17, owned cleanup by+19, upload by+20. Phase caps are setup6, build4, consumers6 and audit1 minute, always further limited by the original work deadline. Re-entering a phase does not reset its cap. Child stage deadlines are passed to Node; the wrapper's synchronous builder also receives the remaining timeout.

`supervisor.py` starts each stage in a new session with a unique inherited scope. On timeout it stops only matching owned PID/starttime/scope records, TERM then KILL within at most two minutes and the original cleanup reserve. Detached tagged browser children are included; foreign scopes and reused PIDs are never signaled. Original logs/state/failure/output are retained; duplicate evidence names are rejected. Actual Linux process-tree behavior has NOT been exercised in this preparation: only clock/ownership decision contracts have run. That first real execution remains an allocated-host validation, not a claimed native/cleanup pass.

The20minute workflow example remains outside .github/workflows and its job is false. It requires a prequalified Node22/pnpm11.25.0 frontend host, browser system libraries and frontend asset/toolchain caches; missing prerequisites fail rather than changing to dev mode. Stage work, cleanup and upload use remaining time from the original file. The upload step is bounded to1minute; the supervisor leaves transition/report margin before the cleanup ceiling.

Root owns the reviewed #27 hookup: `supervisor.main(counter27_stage=...)`. Its callback receives the bounded `stage` function, actual application/QA roots and the SAME clock/output. It must execute the reviewed Node entry under stage name `counter27-consumer` and phase `consumers`; no second Suite builder or fresh relative expiry is allowed. Both UI consumers run before the final audit reserve. Without the root hook or real consumer stage, the joint plan fails closed before advertising success. No #27 source/consumer code is changed here.

`contract-checks.json` and split-contracts.tap retain the earlier633b7edb28-contract proof. `network-budget-checks.json` records the current network/deadline negatives and exact source hashes. Those are fake-route/Git/data/clock/ownership contracts only: no actual HTTP server, browser, frontend build, signal/kill or CI run was started. Root approval of this new helper pin and administrative pipeline/request pins still precedes any host GO.

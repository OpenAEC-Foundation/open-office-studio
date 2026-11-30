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

[workflow.yml.example](workflow.yml.example) is NOT registered under `.github/workflows` and its job is explicitly false. It illustrates separate app/QA checkouts and one15minute Linux frontend job. [recipe.disabled.json](recipe.disabled.json) lists argument arrays and prerequisites. No seven-app/native/runtime build belongs to it. Frontend cache/toolchain absence is FAIL, never predev fallback. C2 does not yet exist; allocation.example.json remains false/null. Integration reviews this exact QA pin before any registration/allocation/dispatch.

The targeted `contracts.node-test.mjs` suite uses tiny owned Git/data fixtures only: missing/mixed/stale/dirty roots, wrong/mixed print imports, changed application/producer helpers, dependency fallback, unsafe/aliasing outputs, generated-entry tampering, receipt metadata/files and cleanup deadlines. It does not import an app, build a frontend, open a browser or prove a C2 runtime result. Test-only temporary roots are verified and removed by the suite.

The first iteration found an escaped-regex error in the new QA import checker (23pass/2fail); that was fixed, with subsequent targeted checks retained separately. Final result:28pass/0fail/0skip. See contract-checks.json and syntax-checks.json for actual counts and bounds. Existing25 geometry/product checks are separate and were already independently checked by integration.

[review-manifest.json](review-manifest.json) separates canonical application inputs from producer/QA inputs. Parser and contract checks do not establish production bundling, route behavior, actual pixels/XML downloads or native/platform acceptance. Those remain for the exact allocated C2. #380 stays open.

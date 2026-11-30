# Disabled optimized Suite consumer for #27 / C2

Status: prepared for review only. The committed request is closed (`executionApproved=false`, `reviewApproved=false`, envelope contract pending); C2, QA source, producer, receipt and output-root pins are null. No production frontend build, actual browser, app, CI, workflow, artifact download or feedback POST has run in this preparation.

This is a consumer, not another builder. D410 owns the optimized Suite producer. The source feature remains `36c2b678` and its historical proof on `4409e496` is unchanged.

## Authoritative producer contract

- The future C2 application root is separate from this QA root.
- Reuse the unmodified `appRoot/scripts/writer-proefbuild.mjs` export `verifyBuildReceipt({outDir: appRoot/.local/chord380-optimized-office, route:'/office/', receiptPath:outDir+'.build.json', cwd:appRoot})`.
- Build receipt schemaVersion 1 binds exact source/tree, route, output-relative path, dependency lock SHA256, builder SHA256 and every regular output file path→SHA256. Its verifier refuses links, extra/missing/changed files and dirty application source. It does **not** contain native modes or sizes; the consumer makes no producer mode/size claim.
- D410's proposed wrapper envelope schema is `chord380-optimized-office-build-v2`, variant `office`. It includes route/source/tree, producer source/tree, execution context, allocation/receipt/wrapper/builder hashes. Its final fields and hashes are still pending D410 freeze/root review. The disabled consumer accepts no unknown schema or unbound envelope: the activation request must contain the entire reviewed expected envelope and its SHA256, not an inferred subset.
- The reviewed wrapper binds `VITE_STUDIO_VARIANT=office`. The consumer separately pins producer-root source/tree, wrapper and review bytes, application source/tree/verifier, QA source/tree/helpers, receipt, envelope and three retained synthetic OOXML inputs. It never calls the build export or CLI.

The static byte server opens only after all reviewed pins/allocation gates and the authoritative verifier pass. It exposes the manifest's `/office/` files using GET/HEAD, hashes bytes before returning them, and offers no write/POST/SPA fallback endpoint. There is no Vite/dev server. Output is written only beneath this QA root's fresh `.local` directory, with separate browser profiles; it does not write to AppRoot or reuse/overwrite an output directory. Own before/after inventories additionally record output entry type and file size/hash; they do not invent producer fields or a native mode claim.

## Narrow combination checks

The prepared driver uses real UI file choice, pointer and keyboard editing; no editor API/content/focus setter.

1. Choose one known retained OOXML source per Writer/Spreadsheet/Presentation; close/reopen the persistent browser context and verify the local preference/snapshot inventories.
2. For each module: actual New is untitled/unsaved; real edit → download → Undo/Redo → download; independently inspect OOXML; open in a separate fresh browser context; verify a later New stays pristine and source/stored snapshots remain byte-identical.
3. Replace Writer's default with the bundled Memo from this exact verified production manifest; New must copy its body. Clear it and verify editable blank New. Corrupt only the owned Writer IndexedDB snapshot as an explicitly labelled QA-negative setup; verify the visible warning and editable blank fallback, with other modules unchanged.
4. Preserve exact request, source, producer, receipt, input/output hashes and failures. Verify the complete production inventory again after closing all owned browser contexts/server, even after a browser failure.

The browser blocks service workers and outside-origin/non-GET network requests. No Tauri object is injected; no feedback is sent. A worker, route, JavaScript, inventory or functional failure keeps the result FAIL. Each approved request uses a fresh nonce and expiry (at most 20 minutes); browser work stops one minute before expiry for cleanup. No auto retry/next build/next platform follows.

## Preparation validation and limits

23 local Node contract tests pass (no skips): closed-entrypoint denial, request/schema/pin/expiry/network/platform-negative cases, path containment, synthetic file-inventory mutation, owned temporary symlink/junction rejection, and output-ancestor link rejection with absent-.local acceptance. These tests never invoke the producer verifier on a real application root, start HTTP/browser, build an app or consume a product package. Syntax checks pass for the three executable helpers. This is not an executed optimized-product/browser PASS.

The final producer-envelope compatibility, actual C2 pins and approved runtime request remain mandatory review/allocation gates. The driver and cleanup paths still need their first real approved browser execution. Windows/Linux/macOS native operation is outside this consumer and remains separate integration evidence.

## Activation by the coordinator only

After the root reviews these exact helper hashes and D410's final envelope, it may prepare an ignored runtime request with explicit source/tree/paths/hashes, the complete expected envelope, a fresh nonce/expiry/reference, and the approved allocation flags. The tracked closed template is never rewritten into a standing GO. No future code is pre-approved.

```powershell
node --test qa/default-template27/optimized/contract.test.mjs
# After separate exact root review and allocation only:
node qa/default-template27/optimized/run.mjs .local/<frozen-consumer-request>.json
```

No active workflow is added. No source feature, main, tag, release, original #27 evidence, #380 code, runtime or shared build script is edited. Preparation uses only its own temporary contract-test directories; they are removed after containment checks. No recording or Computer Use session was started.

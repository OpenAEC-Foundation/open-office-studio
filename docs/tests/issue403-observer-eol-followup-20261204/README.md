# #403 observer patch checkout-byte correction

This changes only QA portability. The proposed instrumentation's canonical Git bytes remain SHA256 `ae48ef9c2fae2b93fb0e1d4c4e7f0aa3bf87823decdff67b6c039d05a59beedf`; app source remains main25, patch unapplied, all build/native allocations closed.

The coordinator's independent fresh Windows sparse checkout of immutable `edf46ab353fdf82be8cd5d61be9db9d548114165` passed 27 pure controls, then stopped at the patch-headline parser: `core.autocrlf` had converted the working patch to CRLF. That is a QA parser/byte-binding failure, not a product failure. The original EDF canonical 34-check result and this distinct fresh-checkout failure remain history. No raw second-review receipt was supplied at correction time; `reviewer-observation.json` explicitly attributes the observation rather than fabricating one.

An exact per-file attribute now requires LF for `qa/issue403-observability/instrumentation.proposed.patch`. The checker also refuses any CR byte before parsing and checks the raw patch hash against the proposal. It never normalizes an unexpected working file or falls back to another hash. Negative CRLF input is rejected.

**36 pure controls PASS.** An actual Git `checkout-index` with `core.autocrlf=true` wrote the indexed attribute and patch into a fresh own prefix: its patch equals canonical EDF bytes exactly, zero CR bytes, 250 LF bytes and unchanged SHA ae48…. This tests the real Git checkout conversion, not a full app checkout/build. See `fresh-checkout.json` and `contracts.json`.

No observer logic, SDK hook, application behavior, retry, delay, model mutation or source pin changed. The new contract report is here; old 43dd and EDF reports remain unchanged. No SDK/WASM/app/native/build/browser was initialized. Own checks completed; only inactive own checkout scratch is retained under `.local/issue403-fresh-eol-checkout`. No GUI/capture/Computer Use/session/server is open.

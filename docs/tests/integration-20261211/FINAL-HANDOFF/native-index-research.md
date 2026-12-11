# Native index contract: offline qualification only

The original436-byte Vite index and retained439-byte native response are preserved separately. The live frontend guard remains unchanged and still rejects that pair. The storage case is NOTRUN.

The local Rust qualifier uses dom_query=0.28.0 without default features, matching tauri-utils2.10.2. All51registry lock entries exactly match the app lock; all44actually compiled registry crates were checked against their checksum-qualified local archives, including1743source files across50available archives. The one absent archive is Redox-only and was not compiled. No dependency was downloaded or selected outside the app lock.

The qualifier checks that the actual index contains no HTTP script, inline style or inline script that Tauri's CSP map could mutate, then performs exactly Document::from(input).html(). This matches the locked tauri-codegen -> tauri-utils/html2 -> dom_query -> html5ever source chain. Output is439bytes/SHA4423372b7453564e0bea0ff8405710a12e2f7ae6d70dfb357704f03d2d96d13a, exactly equal to every retained served byte. This is a whole-byte derivation for this retained case, not a general DOM normalization rule.

Ten input mutants exercise changed language/body/CSS/module source, unsupported CSP selectors, invalid UTF8 and oversize. Three wire-byte flips are rejected by the derived whole-byte digest. The equivalent-doctype mutant deliberately produces the same serialized output but changes the original input digest: keeping the original built-input hash is mandatory, so serialization cannot silently authorize modified source.

The mini Rust build took16.1seconds offline. It is not an Office/WASM/driver build; its process only reads HTML and writes serialized bytes. No frontend/runtime policy was changed. Do not execute this research automatically. Existing local outputs remain under .local/native-index-rust-qual; the compiled research executable is intentionally not committed.

For a future producer, tauri-codegen EmbeddedAssets::compress_file first applies map_core_assets, then hashes the transformed input and writes OUT_DIR/tauri-codegen-assets/hash.html (possibly Brotli). ToTokens embeds that file through include_bytes. Retaining and qualifying that actual post-codegen output with its emitted /index.html mapping and exact app ELF is preferred to reimplementing serialization. That extraction/provenance step is not implemented here.

The separate disabled-proposal.json specifies two explicit built/embedded index fields and unchanged hard native origin/literal/module-byte guards. It grants no authority. The native module fetch was never reached in the failed allocation, and no module-byte PASS or app normal-lifecycle PASS is claimed. New source implementation, paired regressions and independent review are still required; no host retry was started.

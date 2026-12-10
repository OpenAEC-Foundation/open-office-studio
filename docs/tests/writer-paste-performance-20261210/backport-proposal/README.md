# Source-only backport proposal: upstream PR2351

This proposal appends the existing upstream long-paragraph optimization to the application's frozen 0.5.1 core source. It does **not** replace either bundled WASM file, start a build, establish ABI equivalence, or make the application performance-fixed.

## Source closure

- Upstream: `https://github.com/openooxml/betteroffice`.
- Frozen application-core source: `4e982c3aea0065578604c3fe7727938533888f66`.
- Exact archive SHA256: `a773c08b10e0a09e1f4f349cae7889b9f79f2e560ac3f16a0e5b94e25316ade7` (53,049,820 bytes), independently downloaded and checked.
- Existing application patch SHA256: `2c69ecf9a6e8d177e3a85108c0a3779a3883e16c99a69636587fcb17acae1d15`.
- Reused optimization: upstream `065ebbaab4416988f37e501505cbb2f648773e40`, PR2351. This is a backport of that change, not an upgrade to current upstream main or a new ASCII-only product implementation.

The original application patch is an **exact byte prefix** of the proposed combined patch. All its math, notes, fields, story-container/stack and other existing changes remain in the patch. The appended delta changes five core source files only. It adds shared per-run UTF-16 indices to display construction and line resolution; the public line-resolver signature remains available.

`utf16_index.rs` is the unchanged complete upstream module, Git blob `54e73754b4157e760cc66ec28ac7065b3e9dbb97`. The frozen `resolve_lines.rs` equals the upstream fix's parent blob exactly, so that file is a direct reuse of the upstream fixed file. `place.rs` and `lib.rs` receive the corresponding cache plumbing. `display_list.rs` is adapted to the older API while preserving the application's whole-label footnote/endnote bypass and semantic position handling. Its existing `utf16_len` helper remains for the note path.

## Local checks and limits

- `git apply --check` and actual application of the **whole combined patch** to clean archive files pass. All five resulting files match the expected candidate as canonical LF bytes; source SHA256 values are in `combined-apply-receipt.json`.
- Windows Git's initial autocrlf output caused a raw newline-only comparison mismatch. The retained successful closure explicitly uses `core.autocrlf=false` and `core.eol=lf`, matching the Linux producer's source representation. Initial incomplete fixture extraction checks failed before source application; they are not core-test results.
- Rustfmt 1.99.1 parses all five candidate files without rewriting them. This is a syntax check, **not** a crate compile or the pinned Rust 1.98.1 producer.
- The separate standalone upstream index/reference probe passes 16,784 comparisons; it does not substitute for the complete new Rust groups or application tests.
- No bundled WASM, application adapter, lockfile, workflow, signing or release code changes are included.

## Additive tests and existing producer

The patch retains upstream's index and randomized line-resolution preservation tests. A small additional test preserves multi-character footnote/endnote labels as one semantic position. The existing producer's `--controle` now additionally runs:

```text
cargo test -p betteroffice-docx-layout --locked --lib utf16_index::tests -- --test-threads=2
cargo test -p betteroffice-docx-layout --locked --lib shared_offsets_ -- --test-threads=2
```

The second filter includes both randomized resolvers and the note-label test. Every previous story, field, math, Chicago, note, table and seed group remains. Those new complete-crate checks are **NOT RUN locally**.

After independent source review, the integrator may allocate one existing `.github/workflows/tekstkern.yml` run, with its pinned Rust 1.98.1, wasm-bindgen 0.2.129 and Binaryen 132. The 60-minute cap, queue allowance, artifact verification and cleanup must fit before the 15:45 CET hard stop. This leaf chat does not dispatch it.

Actual producer success, unchanged imports/exports and pinned source/artifact checks are required before considering any vendor replacement. Then repeat the same canonical application fixture before/after, including strict independent XML, Undo/Redo, save and fresh-process reopen. Windows/Linux/macOS and supported browser gaps remain explicit. A reduction in UTF-16 slice work does not by itself prove the glyph-delay issue fully solved.

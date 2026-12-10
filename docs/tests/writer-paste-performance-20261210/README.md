# Writer long-paragraph paste investigation — 10 December 2026

The temporary spelling-underlines-without-glyphs observation is independently reproduced in a source-bound browser experiment. A specific, already-fixed upstream engine hotspot is identified. **There is no application fix, replacement WASM, cross-platform performance acceptance or main-merge recommendation in this delivery.**

## Fixed application and scope

- Application `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree `a7c901fc4462c70667e40012f157b606eccea3c0`, development version 2026.50.1.
- Own branch `codex/writer-paste-performance-20261210`. Product source, SDK/package lock, compatibility adapters and vendor kernels are unchanged.
- Windows, local headless Chromium, 1366×900, CPU rate unchanged, spelling enabled. Existing `app-performance.config.ts` exposes a research-only read bridge. This is not a native package or ordinary production build acceptance claim.
- The later ODF-only PR436 main transition changes no Writer/render/font/clipboard inputs. These observations nevertheless remain labelled with their actual older application baseline.
- The user could not identify the original #366 document. This synthetic case is not the minutes-stuck page-counter reproduction in #366, nor #433 paste-intent or #435 rich-format range mapping.

## Reproduction and safeguards

The synthetic seed is 7,579 characters, repeated using genuine browser Ctrl+A, Ctrl+C, Ctrl+End and Ctrl+V three times. Expected final body text is exactly 60,632 characters. Each variant uses a fresh browser context. Input is not flushed, saved, undone or reset to force rendering during the 35-second final idle window.

Passive, bounded instrumentation records input events, long tasks, font loading, worker message metadata, numeric SDK timings and canvas dimensions. It forwards the same messages and transfer lists. The explicitly separate `sdk-profile` experiment changes only the SDK's existing `applyInput.profile` flag to request phase timings; its measurements are not uninstrumented acceptance timings.

DOM/API observations are sampled at fixed times. Screenshots are additional observations, not a proof that a correctly sized canvas contains glyphs. Reading and screenshot overhead is included; precise paint completion is bounded by the observations, not continuously measured.

All ordinary successful runs save through the actual browser Save As/download route and reopen in a fresh context. Independent Python ZIP/XML audits are retained separately; the JS text-only reader is insufficient to establish XML well-formedness.

## Findings

1. The default route shows the new final page with red spelling underlines but no glyphs. The same run later becomes readable without input. Both the original namespace-alias fixture and the canonical-prefix fixture reproduce this. The canonical case has 15 final pages, matching the earlier native observation's approximate document size.
2. The existing diagnostic `?offscreenReplay=0` route shows readable new-page glyphs earlier. It still performs expensive engine work and additional synchronization. This is evidence about presentation timing, not a proposed product workaround or proof that the worker is the sole cause.
3. In the retained single-paragraph profiler run, the third paste's engine time is 4,024.3 ms: edit 1.1 ms, measurement 527.1 ms, pagination 82.3 ms, display construction 3,257.1 ms, display total 3,347.9 ms and encoding 63.6 ms. A later sync costs about 2,097 ms and background page construction about 1,098 ms. These are one instrumented run, not a promised speedup.
4. No font loading events occur during these paste windows. This does not exclude other font-related CPU work.
5. Dividing identical joined text across six initial paragraphs changes both paragraph lengths **and the SDK paste route** (`applyUpdate` instead of `applyInput`). Its faster engine timings are therefore a confounded control, not proof that paragraph length alone causes the visible omission.

Original screenshots:

- [Default, underlines without glyphs at approximately 6.5 seconds](evidence/default-round3-6500.png).
- [Default, readable later without input](evidence/default-round3-11000.png).
- [Diagnostic DOM presentation at approximately 6.5 seconds](evidence/offscreenReplay0-round3-6500.png).

## Independent output audit and preserved failure

`evidence/independent-xml-audit.json` audits the actual saved outputs with a second parser. The first six-paragraph alias-namespace control produced duplicate expanded-name `Ignorable` attributes and is **not accepted as a data-preservation pass**, despite the original text-only test and tolerant reopen succeeding. Its original `results.json`, invalid DOCX and parser failure are preserved. No product cause or separate fix is inferred here.

Canonical-prefix variants preserve a normal declared `w`/`mc` namespace envelope and are separately retained. They do not overwrite or relabel the old evidence. Fixture preparation also encountered a Python `ZipInfo` reuse error while creating a second fixture; the completed first canonical fixture was CRC/XML checked before reuse, and the second was rebuilt with copied ZIP metadata. This was fixture-generation failure, not application behavior.

## Existing upstream solution

The application pins [openooxml/betteroffice](https://github.com/openooxml/betteroffice) source `4e982c3aea0065578604c3fe7727938533888f66`. Its `crates/docx-layout/src/display_list.rs` Git blob is `048c6391d1347df451f37757e2385fc4ac48e7c8`.

In that source, each line/paint slice repeatedly measures and scans the complete text run in `utf16_len`, `slice_utf16_with_total`, `resolve_line_segments` and `authoritative_line_items`. The scan continues beyond the requested slice end. Long single runs therefore incur repeated whole-run work.

Upstream already addresses this in [commit 065ebbaab4416988f37e501505cbb2f648773e40 / PR2351](https://github.com/openooxml/betteroffice/commit/065ebbaab4416988f37e501505cbb2f648773e40): shared UTF-16 indices, scalar-boundary preservation and removal of complete-run copies. It changes `display_list.rs`, `lib.rs`, `place.rs`, `resolve_lines.rs`, adds `utf16_index.rs`, and adds a renderer regression. The current upstream main was independently read at `fb9c0dd3786c8cbc71845077bb3b99af9a00dfa1`; it retains this route. API bodies and Git-blob hashes were verified.

The earlier private ASCII-only probe is superseded as a product proposal. Reuse/backport the existing upstream solution rather than creating a competing implementation. The app's existing footnote/math modifications touch adjacent code and must remain intact. No patch has been applied to them.

## Standalone upstream algorithm check

`upstream-probe/` contains the unchanged production implementation of the upstream index module (with local LF/CRLF normalization), the literal pinned reference helper, a standalone test/benchmark, license and execution receipts. Its 16,784 slice comparisons cover ASCII, accents, combining marks, astral emoji, ZWJ, RTL, CJK, NUL, empty/reversed/out-of-range bounds and repeated text. The cache's repeated lookup returns the same index instance.

The retained benchmark shows substantially less helper work for ASCII and Unicode, with exactly equal emitted bytes. It is an optimized Windows Rust 1.99.1 standalone executable, **not the repository-pinned Rust 1.98.1 build, a full-crate test, a WASM comparison or an application speedup measurement**. Initial wrapper compilation errors are not application failures. Rebuild commands:

```powershell
rustc +stable --test -O docs/tests/writer-paste-performance-20261210/upstream-probe/upstream_utf16_probe.rs -o .local/upstream-utf16-tests.exe
.local/upstream-utf16-tests.exe --nocapture
rustc +stable -O docs/tests/writer-paste-performance-20261210/upstream-probe/upstream_utf16_probe.rs -o .local/upstream-utf16-bench.exe
.local/upstream-utf16-bench.exe
```

## Repeating the browser experiment

Prepare the normal source-verified fonts/dictionaries/spelling assets. The local research build reused an existing spelling module only after its source bytes and source-version hash `663989181ec0cd4b` matched; it is not a release license/package qualification.

```powershell
pnpm exec vite build --config scripts/writer-paste-diagnostic.config.ts
node scripts/meet-writer-paste-diagnostic.mjs baseline
```

Optional bounded variants use `OOS_PASTE_MODES=default`, `OOS_PASTE_ENGINE_PROFILE=1`, or `OOS_PASTE_FIXTURE=docs/tests/writer-paste-performance-20261210/fixtures/six-paragraphs-canonical.docx`. Keep different inputs and profiler variants labelled separately. The final harness records its own SHA-256 and fixture SHA-256. Early exploratory runs predate that addition and do not have a per-run harness hash; their application build stayed fixed and their raw evidence is preserved.

## Remaining work

- Coordinate exact native/Rust ownership and check any other computer's active engine PR before editing the core.
- Review a minimal backport preserving the existing note/math patches. Build/test the full core with the pinned toolchain and retain imports/exports/checksums.
- Compare the resulting app before/after using the same canonical fixture and rendering route; verify text, formatting, Undo/Redo, save and independent fresh-process reopen. Treat remaining presentation delay independently if it persists after the engine optimization.
- Record Windows/Linux/macOS and supported browser checks on one resulting code point. Current new performance scenarios cover only Windows headless Chromium; earlier native observations and general browser CI are separate evidence.
- No vendor replacement, native build, main merge, tag or publication is authorized by this evidence alone. The integrator retains main/CI coordination; the other computer owns releases.

Owned headless browsers and preview servers are closed in each retained completed run. The earlier native ODF session is separately closed and its Computer Use runtime reset; no new native GUI/capture was started for these browser experiments.

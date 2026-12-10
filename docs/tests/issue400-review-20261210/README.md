# Issue 400 — current import and kernel qualification

Source: `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree
`a7c901fc4462c70667e40012f157b606eccea3c0`, version 2026.50.1.
Only regression tests and this evidence were added. No application fix or
issue closure is claimed. [Issue 400](https://github.com/OpenAEC-Foundation/open-office-studio/issues/400)
remains open; [PR 431](https://github.com/OpenAEC-Foundation/open-office-studio/pull/431)
already supplied a production browser regression, but that is separate from
today's local engine checks.

The current app refuses content controls deeper than 27 levels before opening
them. The actual vendored editing kernel (`728af1f6…`) also refuses the new
40-level fixture with `resource limit nestingDepth exceeded in word/document.xml`.
It does not raise a WebAssembly runtime trap. A new session in that same loaded
kernel then opens an ordinary document, edits it, saves it and reopens it.
The 0-, 26- and 27-level controls retain their text and every distinct positive
control identifier through save and fresh-session reopen. Nested text resides
in child stories; inspecting only the body would incorrectly report it missing.

| Acceptance boundary | Result |
| --- | --- |
| DOCX, DOTX and DOCM app preflight, new 40-level fixture | PASS: actionable refusal, unchanged input, no conversion |
| Actual patched WASM refusal followed by ordinary edit/save/reopen | PASS in a separate bounded Node child |
| Current 0/26/27 controls, text and identifiers | PASS through actual WASM and two save/reopen cycles |
| Selected note-numbering, reference and field regressions | 64 existing checks PASS; seven new checks PASS separately |
| Historical fixture with SHA `77c9a5f4…` | NOT RUN: exact original bytes were not available |
| Normal Writer UI on this freeze | NOT RUN here; central browser evidence is separate |
| Windows/Linux/macOS native UI | NOT RUN here |
| Parallel native Rust preview | NOT RUN; no unaffectedness claim |

The main file picker, host input, OS file association and email attachment
routes enter `bereidOpenen` before creating a document tab. Templates, examples
and stored defaults have their own package checks. The independent read-only
browser preview passes bytes directly to its editor and uses the same kernel
build plugin, but its dynamic error and recovery behavior was not tested.
See the exact source anchors and limitations in [result.json](result.json).

The existing package regression used `parseDocx`/`repackDocx`, which alone did
not exercise editing WASM. The new regression fills that gap. The standalone
child uses the production compatibility loader, checks both kernel hashes and
the pinned ABI, and has a 20-second parent timeout. It changes no installed SDK
files. No new SDK pin, application build, browser, native host or download was
needed. Tests ran locally on Windows; that is not Linux execution.

The 71-case combined preparation run retains its original 70-PASS/one-failure
result: the first cold dynamic-import case hit the existing five-second test
limit. Moving that same import to module setup matches the application's
static import. No timeout or functional criterion was relaxed. The final
seven-case isolated file passed; the other 64 cases were unchanged and already
passed. Initial QA assumptions about reopening an occupied session and reading
only the body are also retained and explicitly distinguished from product
failures.

The first current published tag containing the new container-limited kernel is
[v2026.50.1](https://github.com/OpenAEC-Foundation/open-office-studio/releases/tag/v2026.50.1),
published on 8 December at commit `dc7a01e8…`. Its two kernel blobs equal those
tested here. It differs from today's `ba7df995…` despite the same version string.
This identifies the first published mitigation, not a fully accepted issue-400
repair or a new release-package/native test.

The original failure evidence remains unchanged. All owned local commands
finished; no GUI, Computer Use or capture session was started. No issue, main,
tag, release or publication writes were performed.

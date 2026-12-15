# Independent consumer review: ef9b2366

Verdict: **CHANGES_REQUIRED_QA_ONLY**. The previously reviewed #443 product remains source/direct-WASM PASS. This receipt concerns only the five import-only consumer files frozen at `ef9b2366a398a87349da7c46fc9120f57f33ab0c`. The combined APP `b214cc9f` retains all 12 reviewed product inputs.

The 11 supplied pure contracts pass, but three acceptance boundaries need correction before any allocation:

1. The first saved baseline has no independent fixture-preservation floor; the title-edited checkpoint has no oracle limiting its delta to the intended text edit. The actual helpers accept an initial output missing the unknown source part, then accept comparisons to that already damaged reference.
2. The layout relationship oracle accepts a selected Target change plus an invalid Relationships root rename. It verifies relationship attributes but does not preserve the remainder of the selected XML part.
3. All 21 input callsites need fresh work-deadline fences, not only the selection helper. The actual extracted choose and history functions continue sending model-recorded keys after a preceding awaited click crosses workEnd. Save fill/Save, layout choose/read/Apply and the other recorded input sequences have the same source gap. An outer kill at full expiry does not establish the ten-second cleanup boundary.

`review.json` gives exact file/line, acceptance criterion and required narrow closure. `counterexamples.mjs` invokes the real immutable helpers; the retained PPTX inputs/outputs prove the two oracle gaps. `clock-control.mjs` and `input-contract.mjs` extract actual function bodies/AST from the immutable snapshot and use controlled page/select/clock objects. They do not operate a browser or synthesize a product failure.

`freeze-snapshot.py` reconstructs the five files and fictional fixture from exact Git blobs into the review worktree's private `.local` directory; the pure contracts were rerun there so concurrent author edits cannot affect the result. Raw reports are preserved byte-for-byte. The retained mutated ZIP byte hashes describe those actual generated controls; only the declared source/prepared fixture hash is asserted timezone deterministic.

No approved consumer execution, SDK initialization, browser, native UI, host, GUI, capture, clipboard, application build, artifact download, CI dispatch or main action was performed. The parent/manual runner remains a separate future immutable review. No execution authority is granted.

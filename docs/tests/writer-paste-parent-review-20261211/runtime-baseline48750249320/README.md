# Independent actual baseline evidence — run 48750249320

**Audit PASS; bounded product-formatting result FAIL.**
Attempt 1 / Linux job `149863922613`, unchanged application `6b3affdc` / tree
`bc1d5a38`, QA parent `7382e9b` / tree `f3e71eea`. This is the explicitly
diagnostic baseline, not application acceptance or the three-paste #433 case.

The two real saved DOCX files are byte-identical: 36,670 bytes, SHA256
`ac57e77576127e567f0cdbd3fb8453a88501a9ce5430fe934df495fb56c92e06`.
Independent ZIP/CRC/XML/relationship inspection finds one paragraph/no table,
exactly `CONTROL: BOLD ITALIC tail` (25 characters), no bold characters and
italic positions **0, 8, 13, 20** (zero based). Expected bold positions 9–12 and
italic positions 14–19 are absent. Applied Normal/DefaultParagraphFont chains
and document defaults contain no inherited emphasis; resolving them gives the
same indices. This is not a direct-style-only oracle false negative.

Both original PNGs were viewed. They show the complete line and end caret,
without the intended BOLD/ITALIC emphasis. The exact misplaced italic indices
come from XML, not guesses about pixel glyph appearance.

The retained 37-event ledger contains one trusted ordinary Ctrl+V key and one
trusted HTML/plain paste on the actual editable Writer-body textarea. The
clipboard readback is exact and all nine prefix input characters are trusted
body input preceding that paste. The unrelated initial untrusted file-input
event is normal document upload machinery, not paste-delivery evidence.

Timeline (retained wall-clock milliseconds): paste `1796979853593`; passive
added-node completion witness `1796979853724`; first DOCX retained
`1796979854257`; second save starts `1796979854380`; second DOCX retained
`1796979854474`. The second export explicitly follows the DOM witness and is
still byte-identically wrong. The result is not confined to a first export
issued before that witness. The marker remains observer delivery of a DOM node,
**not** an SDK/model/receiver/selection acknowledgement or exact mount time.
Internal begin/end values, causal mechanism and broader asynchronous effects
are not proved. Both initial and later assertions remain FAIL.

The original 705,007-byte official ZIP was reused without another GET. All 28
safe unique members, CRC and recorded hashes pass. Request/source/build joins
include all 6,910 canonical application Git inputs, unchanged initial/pre-case
binding, builder/lock/fixture identity, 717 build-inventory entries and 87 served
hash records matching that inventory. Full frontend bytes are not retained in
this small artifact and were not locally rehashed; server-served witnesses are
not an independent Wasm-instantiation trace. The failure path does not reach the
post-case full receipt/source recheck, which remains an explicit limitation.

Leaf context cleanup has no errors; parent context/browser/server cleanup all
report true. Supervisor observes its root exit 1, no signal/timeout; work and
cleanup finish within original clocks. Undo, Redo, reopen, hosted route,
Windows/macOS/native and the #433 fast pair are NOT_RUN. The earlier C1 argument
infrastructure failure is preserved separately and remains FAIL.

The auditor performed only existing-file/source/XML/image inspection: no new
test, application code, browser, clipboard action, build, host, dispatch,
download, main, release or publication action.

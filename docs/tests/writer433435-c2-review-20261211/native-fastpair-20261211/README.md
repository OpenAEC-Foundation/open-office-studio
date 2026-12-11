# Native Writer433 fast-pair retained data audit

**PASS_BOUNDED_RETAINED_NATIVE_FASTPAIR_DATA**. The claimed APP is C2
`55944b64` / tree `daa88666`; package/executable identity, full process lifecycle
and fresh-process reopening remain pending the sole operator's final receipts.
This supplements `native-partial-20261211`; none of its earlier limits changes.

All four DOCX packages pass CRC, member safety/uniqueness, all 16 XML parts,
13 internal relationships, and independent effective bold/italic projection.
The saved fast pair is exactly 32 characters, `BOLD ITALIC tailBOLD ITALIC tail`:
the first 16 are plain, the second has bold offsets 16–19 and italic 21–26.
Undo's saved document is empty; Redo restores that exact 32-character text and
style projection. ZIP hashes need not be identical. The older slow control
also has the correct pair but is not classified as a fast test.

The immutable owner API receipt records first call start/return
`10:55:22.205Z` / `.287Z`, then second start/return `.287Z` / `.346Z`.
Its complete API envelope is 141 ms, with a zero-ms gap between the first
return and second start. This is **not physical key latency**, a 314-ms claim,
or an independently observed receiver timestamp. The separate older JSON has
a 5,149-ms inter-call gap and is explicitly a slow control.

The three original images were viewed: the pair, empty Undo body and restored
Redo pair match the saved text/style results. A mouse highlight covers part of
the first word in the pair frame; exact offsets come from XML. The Redo status
bar still shows zero words/characters, so no count-render timing assertion is
made. No clipboard MIME or genuine native key-event transcript is fabricated
from these images or API timestamps.

`audit.py` reuses only the existing offline package reader and reproduces the
data and timing assertions. Original DOCX/JPEG/JSON bytes and their hashes are
retained. This reviewer started no GUI, capture, clipboard, application,
browser, SDK, host, CI, build, download or input. This is not immediate435
native acceptance, physical Mac shortcut acceptance, or a full native-suite
claim.

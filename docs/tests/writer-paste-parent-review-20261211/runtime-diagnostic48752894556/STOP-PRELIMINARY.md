# Preliminary evidence — stopped at explicit user request

**PRELIMINARY / AUDIT INCOMPLETE.** The user stopped work to restart the laptop.
No automatic continuation, test, fix, CI dispatch, main merge or publication.

Already completed before the stop: read the actual three range snapshots and
the exact instrumented source positions; viewed both original PNGs; replayed
only the exact pure `koppelOpmaak` function extracted from Git/TypeScript AST.
The replay uses the known synthetic HTML format vector and confirms that the
captured whole `[0,25]` text maps to bold `[]`, italic `[0,8,13,20]`; the intended
fixture subrange `[9,25]` maps to bold 9–12 and italic 14–19. No SDK/Wasm or full
product module was imported or evaluated. This source replay is retained in
`mapper-replay.json` and is not a new browser/native acceptance result.

The retained diagnostic leaf records `before` start/end 0, `afterFlush` head25
and accepted text25, with the same three rows after completion. The previous
uninstrumented baseline independently established the same wrong formatting.
Interpretation remains bounded: wrong application formatting range is supported
for this instrumented case, while SDK internal queue/commit guarantees and
instrumentation timing/serialization effects are not resolved.

The proposed large read-only ZIP/XML/source/clock audit command was rejected by
automatic policy review before execution, without a specific reason. Its whole
archive/CRC/member/source/cleanup qualification is therefore **NOT COMPLETED BY
THIS REVIEWER**. Root's existing archive hash and trace observations must not be
presented as this reviewer's completed independent audit. The original source
archive remains at root's existing `.local/integration-20261211/range-diagnostic-allocation1`.

The already existing leaf report and two PNGs are preserved verbatim here for
handoff. No app, browser, clipboard, capture, host or monitor was started by this
reviewer; all prior own command calls ended. The separate new #435 product fix
is not main-ready according to its author: global keydown/beforeinput may cancel
pending formatting during Save-as filename input. That limitation is only
recorded; no repair or further test was attempted.

# Independent Writer #433 consumer review — 11 December

**PASS — source and pure checks only**, exact QA head
`ed5150938c0121df11d0cc70fbc701bc05db93f8`. No material finding.
The 17-path diff changes only the consumer folder; product source is unchanged.
The frozen #433 fix is not an application candidate or a new runtime PASS.

The explicit Mac functional lane uses one public `PasteAndMatchStyle` CDP edit
command with Shift+Meta (12), no Alt, matching the actual Writer shortcut parser.
The native Option-chord control has distinct allocation identity and explicitly
does not cover that intent setter. There is no transition, fallback or replay
between the two cases. Actual trusted key/paste MIME and body focus must qualify
before functional acceptance; command response by itself is insufficient.

The control prefix is immediately followed by ordinary paste. The fast prefix
has no prefix Save, sleep, readiness poll or commit workaround. The untouched
fast DOCX is retained before delivery/format assertions. Strict plain/rich text
projections, actual Undo/Redo, save and fresh-context import/export remain.
The parent supplies verified application/build bytes and the five-minute
absolute watchdog. First acknowledgement waits at most 500 ms/rest budget;
dispatch/release/observation calls each have a separate one-second/rest bound.
This is not a 500 ms bound on the entire input helper. Timeout races do not
prove transport cancellation: parent context/process teardown remains required.

Observed checks: 29 existing Node controls PASS; three actual shortcut-matcher
tests PASS; 12 additional checks execute the exact Mac helper against explicitly
simulated transport/observer boundaries. The latter cover single command,
terminal rejection/unknown completion/modifier/release failures, missing or
invalid acknowledgement, passive observation timeout and an expired budget.
They never instantiate a browser, clipboard event or application model.

Reproduce the two independent source/helper scripts with Node. The helper script
uses the original author checkout to load exact hash-qualified module bytes.
The three matcher tests were run through that checkout's existing Vitest.
Original reports and failed historical native tests are not reclassified.

Real browser delivery, all platforms, actual combined #435 source and both
production routes remain NOT_RUN here. No app, GUI, build, package download,
CI dispatch, host, capture or main/release change was performed by this reviewer.

# Mac SELECT control: first neutral-pair failure

**Overall FAIL; additional application arm remains DELIVERY_NOT_QUALIFIED.**

Read-only owner handoff for run 50274660963/a1, job 155065426953, QA
ed0427a2eedc7965ae442e7085aeda0cdcc7f8c8. Only the original cached artifact
17215404215 was read: 679840 bytes, SHA256
3e02bab528e8c210376d6981c8b5b2dfd68825e68526f082450f7e0ea46dc883,
37 members, CRC checks passed. There was no GET, host, GUI, new input or retry.
The independent peer owns the broader actual-proof audit. `receipt.json`
retains the exact primary error, source/environment, packet bodies and key rows.

Observed environment: darwin, renderer MacIntel, HeadlessChrome 151.0.7922.34,
Playwright-core 1.62.1 and QA lock e33a6acf. The seven relevant executed pointer,
packet, observer and acceptance function bodies match the reviewed fb0 source.
All retained states match the exact synthetic fixture HTML on about:blank, with
no script nodes, one form, ten options and zero network/WS attempts. APP747f is
read-only source provenance; its name in the report is not an application run.

| Phase | Actually executed and observed |
| --- | --- |
| A | One fresh synthetic context, stable physical SELECT pointer, two normal public Playwright ArrowUp presses. Four trusted own/focused/connected SELECT keydown/up rows all show en-US; no input/change/submit. Baseline noncommit reproduced. A's direct phase close completed before B. |
| B | A separate fresh identical context, physical SELECT pointer, own public CDP page target, **one** raw ArrowUp down/up pair. Exactly two packet entries are attempted/resolved; down has commands `[]`, keycode 38 and zero modifiers. Trusted SELECT down/up both show en-US. No input/change/submit. Post-pair and retained failure state remain en-US. |
| Stop | `requireCommit` line 157 fails its first value assertion, en-US versus expected en-GB, at the first B-loop invocation (run line 261). The remaining causal-order assertions were not reached in this actual run. |
| Not run | B's second ArrowUp pair and en-GB→nl-NL transition; any Enter; any application consumer, app-route input or app save/reopen. |

`neutral-arrow-en-GB` is an expected-stage label, **not an observed value**.
The plan's two desired B targets do not mean two pairs were executed. A's empty
packet list means ordinary Playwright's underlying packets were not traced;
its actual four key events are retained. The B row remains INCOMPLETE and has
no success-path `closed` flag; the separate cleanup receipt records both
contexts and the session closed, with no unresolved creation or cleanup errors.
Parent browser/context cleanup also records true. These are browser resource
receipts, not physical/native desktop acceptance.

The top-level `noAppLoaded` flag remains PENDING_QUALIFICATION because its final
success assignment is after both arms. That default is not evidence that the
APP loaded. Conversely, parent NOT_RUN/NOT_STARTED fields are not counted as
actions. The retained about:blank fixture bodies, zero scripts/traffic, source
flow and absence of an app consumer are the observed scope boundary.

The noncommit is reproduced without application handlers, and the proposed
command-free first pair did not meet the SELECT qualification gate. This does
not establish a browser/OS/Playwright root cause, prove that all app handlers are
innocent, or say what an unexecuted second pair/other route would do. It does not
repair, close or reverse either original Mac application FAIL. No further route,
input correction, assertion relaxation, product issue or allocation is proposed.
The application arm remains unqualified and all runtime code stays unchanged.

# Independent existing-read diagnostic source review

**PASS — source and targeted pure checks only**, exact QA
`35c87cb7750f00ad43a6964989a57d0b081b7068` / tree `3971dc65…`.
Instrumented APP is a distinct immutable source
`bfedbe04ceb19c9017c3bf2221ff29515fc08a06` / tree `584cc2ef…`.

The sole APP difference from frozen `6b3affdc` is exactly three callback calls
passing the already acquired `begin`, `eind` and `gelezen` values. Removing them
reproduces the original file byte for byte. No additional explicit SDK method
read, await, flush, formatter change or input is inserted. Snapshot serialization
still accesses captured object properties and may invoke getters/toJSON, cost
time or throw. This is intentionally observable instrumentation, not transparent
production evidence. Timestamps sample callback entry, not exact SDK acquisition
or receiver acknowledgement.

The normal builder, Vite configuration, dependencies and template are unchanged.
Its actual build receipt must therefore name the instrumented APP; an ordinary
`6b3` receipt cannot be borrowed. All 40 manifest inputs and the full APP/QA
comparison are checked: 6,909 original inputs unchanged, 59 allowed QA-only
changes, no further product difference. The leaf case, transform helper and
completion observer remain exact `88aa98cb` bytes.

Authority is restricted to the new private ref, exact instrumented APP/tree,
baseline435 purpose, static Linux-only matrix and root route. It rejects
acceptance. All tracked requests remain disabled; the generic acceptance stub
has null APP and is not executable under this authority. The ordinary workflow
job remains byte-preserved. Leaf diagnostic collection is enabled, while the
first raw output, one later completion checkpoint, failure status, five-minute
input budget, original parent clock, verifier adapter and cleanup are unchanged.

Independently executed **28 PASS / 0 FAIL / 0 SKIP**: three completion controls,
five source/fixture/oracle controls, fourteen baseline authority/result controls,
two actual-production-verifier regressions and four diagnostic inverse/source/ref
controls. Author-reported typecheck was not rerun. The historical double-transform
6-vs-3 fixture failure remains documented; the adjusted fixture explicitly reads
the frozen basis, while a separate inverse test checks the actual current APP.

Imported older root assembly/control/results receipts remain historical. No
producer build, browser, SDK, clipboard, host, GUI, recording, dispatch, main,
release or publication action was performed by this reviewer. Root alone may
issue one fresh exact diagnostic allocation. Actual behavior remains NOT_RUN;
instrumented observations alone cannot establish the production root cause.

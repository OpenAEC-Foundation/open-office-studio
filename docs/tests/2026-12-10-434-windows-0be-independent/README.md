# Fresh Windows #434 evidence — exact PR436 head0be1dd25

Bounded source/copy-content audit PASS on0be1dd25 / tree388f49ab / 2026.50.1. Both exact4MiB+1 sourcefixtures retain their hashes and initial modification times. Independently parsed saved copies contain numeric XLSX A1=42 and the PPTX text Preserve masters. Native text snapshots show detached Untitled copies, copy notices, OOXML SaveAs, new filenames and reopened contents.

The fresh retained process-handle records contain PID29276 and PID15292, their install paths and start times, HandleOpened=true, WaitForExit=true, HasExited=true and ExitCode0. The earlier15292 timeout remains a separate false/no-exit-code observation; it is not rewritten as success. The final15292 record has exactly the same path and birthtime. No independent newOSquery, input/signal trace or UI-to-PID binding was added.

This evidence is bound to the new unsigned0be installer and successful PR436 producer/run/job APIs. No C1nativePASS is borrowed. The large installer and executable were not re-extracted/rehashed by this reviewer, and a payload-to-installed equality is not independently supplied in the allowed manifest. Windowabsence/runtime-reset remain testerattestations; yellow-border disappearance remains unconfirmed.

No chart/master fidelity, other-platform, clipboard, stable-release, PRmerge or publication approval is implied. Root owns finalhead/check/merge gates. Raw evidence bytes and old timeout are retained without line-ending normalization under raw/. See review.json and raw-manifest.json.

The ODS reopen file is plain native text retaining the document title and A1=42; it has no structured AX/WebArea URL. ODP reopen retains structured AX and its native WebArea URL. Neither snapshot has a PID; the separate process records remain separately qualified.

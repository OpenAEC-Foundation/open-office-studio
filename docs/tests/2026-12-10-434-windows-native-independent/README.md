# Independent native Windows evidence intake — #434 / C1

Bounded content/source-safety audit PASS on C1 d4ae9aeb / 2026.50.1. Both exact4MiB+1 input fixtures still have their original hashes and modification times. Independently parsed saved copies contain numeric XLSX A1=42 and the PPTX text Preserve masters. Retained native accessibility snapshots show Untitled copies, Save as with the OOXML extension, saved output names and reopened content.

PID26168→21460, normal exits and capture reset are tester attestations, not independently reconstructable process receipts. The text snapshots do not contain PID/birth/exit0 evidence. Package provenance reuses the owner-qualified unsigned installer/install manifest and official local APIs; no installer/executable download or second extraction was performed. No independent payload-to-installed executable join is supplied here.

The Windows producer job succeeded; the complete producer run is failure. The separate #433 ordinary rich-control failure stays blocked, with fastkeys/Undo/Redo not run. No wholecandidate release approval, chart/master fidelity, actual image review or new native execution is implied.

Raw relevant bytes are preserved under raw/ with -text Git attributes. raw-manifest.json binds original paths, sizes and hashes. See review.json for exact qualifications.

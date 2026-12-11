# Independent native #435 harness review

Reviewed QA commit: `5423c9ab0853b618779c387ae44cca383d2a3a1a`.
Application/package target remains C2 `55944b64`, tree `daa88666`, unsigned developer version 2026.50.1. This review did not execute that application.

The 20 existing pure contract tests passed. Four complete DOCX packages were independently constructed from the unchanged, SHA-qualified Normal template (`d9086d4a…`). The valid package has exactly `CONTROL: BOLD ITALIC tail`, with bold indices 9–12 and italic indices 14–19. At the reviewed commit the oracle also incorrectly accepted:

- An additional `w:tab` after that text.
- An additional `w:br` after that text.
- A paragraph style inheriting bold for the entire paragraph, including the prefix.

The four original packages and their hashes are retained. The raw first-review receipt and counterexample manifest are unchanged; their absolute paths identify the original local copies. The integration coordinator separately found an absolute-deadline gap around dependency setup. These are QA defects, not independently reproduced product bugs.

Read the candidate's `contracts.mjs` with `audit.mjs` to repeat the four small oracle checks. It imports only that pure contract module; it never imports the native entry or operates the clipboard/UI. On the first reviewed implementation the command exits nonzero because the three negative cases are accepted.

No local GUI, clipboard, capture, app, CI host, application build, or installer download was started by this reviewer. Root's 14:30 CET readiness cutoff expired before review closure; no execution permission follows from a later source-only review. Native #435 immediate-prefix acceptance remains OPEN/NOTRUN in this round. Existing browser and earlier native evidence remain separate.

## Source-only correction review

Successor `9201fc46514d0fb3a34739174c12465032baf52b` received **QA_IMPLEMENTATION_PASS_WITH_RUNTIME_NOTRUN**. Its 24 targeted pure checks passed independently. The same four original DOCX files now produce the required one acceptance and three rejections. The oracle binds the original styles part and rejects extra run controls and foreign styles. The first changed file is retained before semantic checks.

The workflow's dependency install, contract tests and native entry now share the unchanged own-child supervisor's absolute deadline, reserving five minutes for cleanup and upload; checkout/setup have separate bounded caps. YAML wiring, JS/PowerShell parsing and the changed-file diff check passed. The cleanup delta attempts policy restoration even when reading the process report fails. The frozen byte witness and limitations are in `review-9201.json`.

These are reviewed implementation and pure-test results. Actual hosted timing, native clipboard delivery, normal exits and reopening were not executed. No later source-only PASS restores the expired host allocation or automatically resumes this date-bound harness.

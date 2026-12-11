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

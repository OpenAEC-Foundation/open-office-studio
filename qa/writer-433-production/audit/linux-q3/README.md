# Q3 Linux independent owner audit

Application d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c/tree90c6b16b8f63476bc761d431478e44e867229948;
QA wrapper41522529; Writer case a9e79c045625db0c8d2eace73710d6979e82977a777d9d18c7e8001eacbe322a.
Run48527828777/attempt1/Linux149087128331, artifact16395513048/1416920B/
SHA96aec02e7c820cf4285c436477fa64286affa68e8c15493b00c566e744eafff2.
Root's whole-archive/CRC verification is reused. Only existing extracted files
were read here; no GET, clipboard, browser, host, retry or test-driver change.

`read.mjs` independently parses all eleven actual DOCX files without importing
the production case/oracle. It checks each original report's file hashes,
paragraph text and per-character direct b/i, absent style inheritance and inline
controls, actual trusted key/paste MIME/focus/timing, and original cleanup
receipts. `result.json` includes original report/DOCX/PNG hashes and full exact
style indices. An audit-process exit0 confirms these observations; the hosted
application result remains **FAIL**.

- Root route: bounded **PASS**. Seven files checked. Ordinary control and both
  plain prefix checkpoints are exact. The fast pair gap is19.9ms: first sixteen
  pasted characters plain; second BOLD bold and ITALIC italic. Undo restores the
  exact fast-prefix file bytes, Redo restores the exact fast-result bytes.
  Fresh-context reopen preserves the exact text/style projection. Both original
  screenshots were viewed and agree with that result.
- Hosted route: **FAIL**, four files checked. Ordinary control and both prefix
  checkpoints pass. At7.8ms gap, the fast paragraph has bold indices6–10 and
  italic11–17 (including each following space): rich formatting is on the first
  contribution, while the ordinary second contribution is plain. The original
  untouched fast DOCX was saved before the failure. The original failure PNG
  confirms this misplaced emphasis. Undo/Redo/fresh-context are **NOT_RUN**.

Both routes deliver three trusted body-textarea pastes: ordinary plain+HTML,
plain-command plain only, then ordinary plain+HTML again. Clipboard readback is
exact, focus receipts identify the editable body, no page/egress errors are
reported, and contexts/browser/server closed normally in the original receipts.

The actual application's pure mapper applied to both concatenated contributions
starting at offset6 reproduces **every hosted second-paragraph style**, including
the two styled spaces. The correct second contribution starts at22. This is
consistent with a stale/wrong rich-formatting range and therefore the #435
symptom family. It is not the old #433 both-contributions-plain shape. Actual
session start/end and `alsTekst` values were not observed: do not claim a
definitive cause, causal equivalence to #435, or all-route #433 acceptance.

No QA improvement was implemented. A future proposal, if root needs causal
proof, is separately reviewed passive range/flag completion diagnostics with
unchanged acceptance criteria; no retry or sleep until green. This audit grants
no host allocation or product-fix scope.

Erratum to earlier audit prose: `CONTROL: BOLD ITALIC tail` contains25 characters
(9prefix+16clipboard), not24. Earlier array equality compared the full actual
text correctly. Original evidence and audit commits remain preserved.

Reproduce the offline audit from repository root with its qualified dependencies:

```
node qa/writer-433-production/audit/linux-q3/read.mjs <existing-unpacked-fix-round-browser> <audit-output.json>
```

This is Linux browser evidence only; Windows/macOS/native acceptance remains
outside this audit. No application, case, main, issue or release modification.

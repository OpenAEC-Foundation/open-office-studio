# #27 C3 optimized-browser content audit

Independent read-only audit: **PASS for the bounded OOXML default-template browser cases**. This is evidence only. No application code, browser, native app, build, runner or network download was started by this audit.

## Exact execution being audited

- C3 application `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280`, tree `10d9689f84d53f30118a1a5f06a8dd086a5d9854`.
- Executed consumer **B6** `b6eb651b202c343b34f3dd06f0381e8e9fe551b0`, tree `b7881b15dc21632053148de5303f2a0cd7d53df3`. The newer Windows-local201 consumer was not executed.
- Producer `1ae258fb44e57b9341888df48ab4d90c4aee270a`; actual optimized Suite `/office/` output, one existing build shared with #380.
- [Run 46424987816](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46424987816), attempt 1, joint job `141869543148`: coordinator-supplied official SUCCESS. No second API query or download was needed.
- Original artifact `15381855180`: 2,118,859 bytes, SHA256 `ebe758a38e73494f71eb81fb2aa2d5dc07e7e6b9a409065a952f860fe2e2e8e7`. The byte-unchanged ZIP is retained here; all 425 regular members and CRCs were read independently.

## Checks performed

`scripts/audit-default27-c3.py` uses Python standard-library ZIP/XML parsers, not the producing JavaScript oracles. `audit.json` records every assertion and exact input identity.

The 15 real DOCX/XLSX/PPTX downloads cover edit, Undo, Redo, opening/saving in a fresh browser context and subsequent pristine New. Writer body/control boundaries match; Spreadsheet resolves actual worksheet relationships and shared/inline strings and tests Z99 plus all original cell values/types/formulas; Presentation resolves slides and related notes-body placeholders, keeps all text runs, and checks complete unmodified slide XML. Original fixture text is `TEMPLATE27_SOURCE`; the actual C3 edit marker is still named `C2DEFAULT27_EDIT` and is not a C2 runtime claim.

Replacement is checked against the full C3 bundled Memo body, including table cells. Clear and corrupted-snapshot fallback downloads are checked against the bundled blank document plus their exact edit marker. Both bundled sources match hashes in the actual production receipt. The original 38 browser observations include untitled/unsaved New, local persistence after closing/restarting a persistent browser context, Writer-only replacement/clear, visible corruption warning, source-file SHA invariance and no page/network/server errors.

All three initial snapshot ZIP byte strings were also recovered from reassembled retained IndexedDB LevelDB-WAL fragments and matched against exact recorded snapshot sizes/SHA256 and ZIP CRCs. All non-content-type parts equal the original fixture bytes; the only content-type XML change is the main-part template MIME. Snapshot bytes are intentionally not identical to the source package bytes. This recovers byte candidates; it does **not** claim an independent full LevelDB database-state replay. The retained before/after snapshot observations establish unchanged copies/preferences during edit/history/download and repeated New; replacement changes only Writer and receives a new snapshot ID.

Presentation Undo and Redo each record closed SaveAs, actual editable notes focus, enabled notes-specific history, one key attempt and the exact live DOM transition, followed by independent saved-notes XML. Input was one `keyboard.insertText` commit. This new result preserves the earlier C2 whole-run failure unchanged; it does not retrospectively turn it green or assert a product cause for that failure.

## Visual and cleanup evidence

The original `preferences.png` was personally viewed: all three default filenames, choose/change/clear controls and the local-snapshot explanation are visible in the real Suite page. That configuration image is **not** proof of document layout, notes history or fallback rendering. Other #27 states are supported by retained observations and decoded actual files, not a visual claim.

The counter27 stage completed in 33,793 ms. Its supervisor records owned-process-tree closure and the consumer records contexts/server closed without cleanup errors. Work and cleanup finished before the original shared 17-minute work / 19-minute cleanup / 20-minute upload authority; at supervisor completion 1,062,778 ms remained before the upload deadline. Official artifact-upload timing is not independently re-queried by this content audit. Complete retained output-before/output-after dictionaries agree for all 792 output files and match the production receipt. Full output-byte qualification is the coordinator/D410's separate scope; this audit did not rehash the whole Suite output locally.

## Limits and replay

This proves the bounded optimized Linux-hosted Chromium browser route on the exact C3 pin. Native Windows/Linux/macOS behavior, live browser file handles, ODF, unsupported modules and the remainder of parent #27 are open. Fresh contexts are not fresh native application PIDs or a normal native full-app quit. No issue closure or main/publication action follows from this audit.

Replay from the audit worktree, with the exact application and B6 Git objects already available:

```text
python -B scripts/audit-default27-c3.py docs/tests/default27-c3-audit-20261130
```

The script reads the retained ZIP/Git blobs only and writes its own `audit.json`. It makes no network requests and starts no Office/browser process. All local audit CLI commands completed; no local GUI, server, helper, capture or Computer Use session was started or held open. No shared process was touched.

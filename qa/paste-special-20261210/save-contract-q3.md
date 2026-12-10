# Q3 Linux save-contract boundary — 10 December 2026

Actual application C1 remains `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`,
tree `90c6b16b8f63476bc761d431478e44e867229948`; original QA controller
`41522529`. Both `/` and `/office/` remain **FAIL** at the original 8-second
`Save as` wait (`browser.mjs:250`, called from the first history checkpoint).

The already downloaded canonical proof is artifact `16395513048`, 1416920 bytes,
SHA256 `96aec02e7c820cf4285c436477fa64286affa68e8c15493b00c566e744eafff2`.
No additional GET was made. Root retains it at:

```text
C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/integration-20261210/fix3-browser-linux/original-proof.zip
```

Scoped evidence is in its unpacked `app/.local/fix-round-browser/root-paste`
and `hosted-paste` directories. Neither scope contains a PNG. Reports record
completed preflight, one successful Values final output, no later history output,
empty HTTP/WebSocket egress ledgers, resourcesClosed true and no cleanup error.
Independent reads of the **actual retained XLSX files** pass the unchanged oracle
on both routes: preflight contains all 18 expected populated cells; Values has
the full expected 17-cell state. Those are bounded PASS subsets, not a complete
Values/history/reimport or four-mode acceptance result.

`save-triage-q3.json` records exact report/output hashes. Source fixture bytes are
unchanged. No cached/expected/model output is substituted for actual downloads.

## Why a narrow QA correction is justified

C1 `OfficeStudio.tsx:376–381` / `werkbestand.ts:74` sends a document without
a work-file but with an earlier output choice through the ordinary choice route.
`export/bewaar.ts:272–282` produces an actual browser download with no new dialog.
The driver instead sent Mod+S **before installing any download listener** and
always waited for a modal. It therefore does not implement a supported save
contract after its first successful Save as. The failure occurs after Undo;
whether a direct download actually fired for that failing request is **not
recorded**, and no successful persisted Undo is inferred.

The successful Writer route already listens for download and Save as before its
single save command. The new shared Paste Special save helper uses that bounded
race, retains the existing 8-second timeout, clicks Save only for an observed
dialog, and otherwise consumes the directly observed download. A rejection is
terminal even if another observation succeeds later. No second save, uncertainty
fallback, product edit, SDK setter, source/oracle relaxation or cleanup change.

Only pure helper/guard controls have run for this correction. They cover immediate
download, observed dialog/one submit, listener ordering, all command/observation/
submit failures, no save retry, expired work and wrong download type. The original
Q3 reports remain FAIL. Root review/intake and a separately authorized actual run
are still required; no browser, build, CI or host is started by this task.

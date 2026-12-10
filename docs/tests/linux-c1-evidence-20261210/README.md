# C1 Linux evidence qualification — 10 December 2026

**Original Linux job: FAIL.** The failure is a Spreadsheet input/selection
verification timeout before saving. Its product-versus-driver cause is not
proved by the retained evidence. Earlier successful checks in **this C1 run**
remain qualified separately; they do not turn the whole job green.

This task only reads existing evidence. No installer download, installation,
new host, browser/native operation, build, test execution, product/harness patch,
issue change, PR, main merge, tag or publication occurred.

## Immutable binding

| Field | Exact value |
| --- | --- |
| Application | `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c` |
| Tree | `90c6b16b8f63476bc761d431478e44e867229948` |
| Version | `2026.50.1` |
| Original producer | [48520507938, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48520507938) |
| Selected Linux job | [149061756918](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48520507938/job/149061756918), Ubuntu 22.04, FAILURE |
| Job interval | 10 December, 10:00:57Z–10:25:35Z |
| Native artifact | `16393997505`, 1217141 bytes, SHA256 `81f0af38612dd1350d285870dc353d52d186576c6897d2a348fb2e0564956ef3` |
| Package-report artifact | `16393618067`, 692 bytes, SHA256 `3320977cb7b6695d9172db8faa14fe0812d1660131edecbcf41bfbc5f4a76fbc` |
| Original job log | 729797 bytes, SHA256 `c1343783fd98e1808a2675e61f66360983ce30e36798bc811feb9402ec407194` |

Each small artifact was downloaded **once** and its whole bytes checked against
official size/SHA/source/run/upload time inside the selected job. All 34 native
and one report members were read with CRC/SHA checks. Safe-path, duplicate-member,
symlink and expanded-size checks passed. Original ZIPs/APIs/log and member/source
inventories are preserved under `raw/`; artifact expiry is
`2027-03-10T10:00:54Z`. Thirteen relevant C1 Git blobs were qualified.

The 225950643-byte Office archive is **not downloaded**. The report says the DEB
is 74326004 bytes/SHA
`f852f36750a59fcf504230fbb60cde020a54960348b7806d71436db80103ad9b`.
Reported DEB payload executable = installed executable = editorbatch executable:
`f7d6bd1bbe34a7bca8b4cfc195b6db9bbe01f20d4f812ab67ccc9e99fd886a20`.
This is the pinned successful installer-check/native-report chain, not a new
local Linux installation or independent hash of the running executable.

## Concrete failure boundary

At **10:25:30Z**, original log lines 6878–6889 show:

```text
main:497 -> rekenblad:423 -> wacht:34
RuntimeError: De invoer in A1 is nog niet vastgelegd.
Process completed with exit code 1.
```

The exact C1 source first sets the bounded grid and checks H20, Ctrl+Down's last-row
announcement, then Ctrl+Home/name-box A1. It focuses/selects the formula field via
DOM, checks actual field focus, types `Rasterproef`, checks its full draft value,
sends WebDriver Enter, and waits for **`.rekenblad-naamvak.value === "A2"`**.
That last predicate times out. Ctrl+S, saved XLSX XML and Spreadsheet reopen are
**after** this boundary and were not reached. `resultaat.json` has no `xlsx` result.

The timeout message is stronger than its observation: a name-box value does not
independently prove whether A1 was committed. There is no retained post-Enter
DOM/active element, committed grid selection, actual Enter delivery trace,
Raster.xlsx, failure screenshot or cell-read receipt. The reporter therefore
does not establish data loss, a serializer failure, a crash or a definite bad
selection transition. A product defect, focus/driver timing and an overstrong
selection expectation remain causally unresolved. No guard was weakened.

The editorbatch harness, Writer basis harness, formula-bar helper and accessible
grid helper are byte-identical to prior main `ba7df995…`. That comparison does
not prove absence of a C1 interaction/regression; it prevents presenting this one
observation as a demonstrated new source regression.

## Preserved C1 results

| Scope | Qualified result | Evidence/limit |
| --- | --- | --- |
| DEB/AppImage package inspection | Recorded PASS | Exact package report; AppImage native operation not tested here |
| Writer installed-DEB keyboard/save/reopen | PASS within original harness | Report + retained actual DOCX + Find PNG; independent XML below |
| Three ordinary Presentation title rounds | Recorded native PASS | Same output hashes, reopen PNGs; third includes Undo/Redo/save |
| Two Presentation retry controls | Recorded PASS, synthetic fault | Deliberate `api.save` error injection, UI/Ctrl+S recovery; no natural #403 recurrence/cause claim |
| Presentation section/theme | Recorded PASS | Technical review / Ocean checks and reopen; raw resulting PPTX not retained |
| Writer DOCX/ODT readability | Recorded native PASS | Open/reopen detector true in all four checkpoints; screenshots preserved |
| Spreadsheet | FAIL at input/selection verification | Earlier H20/A1/draft assertions passed; save/reopen NOT REACHED |
| Installed MCP server | SKIPPED | Subsequent workflow step did not run; prior-source MCP PASS is not borrowed |

Only one explicit Office output is retained: `Native Linux roundtrip.docx`,
36899 bytes/SHA
`6c2d74c6f9b3a2d3623f6c9c3346f9d6ed9fee96f49bf7326762050c40e366e9`.
Its hash matches the original report. Independent ZIP/XML parsing passes all
16 XML/relationship parts and confirms precisely one body paragraph:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

Document XML SHA is
`dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`.
Static inspection of the original reopened-Find PNG, third Presentation reopen
PNG and Writer ODT reopen PNG confirms the marker/one result, `Een mooi`, and
the three intended ODT lines respectively. No live app/capture was started.
These observations do not certify font or layout fidelity.

### Lifecycle limits

Writer basis verifies session DELETE, process absence and a different reopen PID;
its report also says `ownedApplicationClosed: true`. It does not retain an actual
normal-UI-quit/wait-status-zero/no-signal receipt.

Successful editorbatch contexts use UI **JS clicks**, unique `/proc` ownership,
process disappearance and subsequent DELETE. No actual PID/start/wait-status
receipts or full output packages are retained. The failing Spreadsheet context
unwinds through the context manager's DELETE; its normal UI-close code after
`yield` is not reached. Do not infer a normal exit for that failing lifetime.
WebKit driver termination/job completion is not an application exit-zero oracle.

## #434: real Rust cases, not native app UI acceptance

The selected job builds `packages/odf`'s locked `omzetten` example and sets
`OPENAEC_ODF_TEST_BIN` before running the production routing tests. The original
log records **`scripts/native-odf.test.mjs (15 tests)` PASS**. Its two parameterized
#434 tests cover four source variants: ODS/ODP × large/small loss metadata.

The transport is explicitly stubbed: `window.__TAURI_INTERNALS__.invoke` forwards
conversion to the **real Rust process** with original bytes, empty PATH and an
absent external converter. This is actual native converter execution plus the
production `bereidOpenen`/tab reducer/storage-plan policy, not an installed Tauri
window, real file picker, genuine IPC transport or filesystem overwrite test.

Source-derived acceptance in those successful tests:

- Large metadata is 4 MiB + 1 byte; small controls differ only in whitespace.
- Actual ODS→XLSX contains numeric 42; actual ODP→PPTX contains `Preserve masters`.
- Original input bytes remain equal; returned document is a new XLSX/PPTX copy.
- Large warns `native-odf-inspection-incomplete`; small warns chart/master loss.
- Original work-file token and fingerprint are cleared; the production storage
  policy requires Save as instead of overwriting the ODF source.

The tests write `inspection434-*.ods/odp/xlsx/pptx/json` under
`.local/native-odf-proof`, but the workflow uploads **only** native-linux-basis
and native-editorbatch. None of those #434 outputs/receipts are in the small
native ZIP or other listed proof artifacts. Thus source/log-backed checks pass,
while **independent actual output XML/hash audit is unavailable**. The opaque
runner profile cache is not substituted for canonical output evidence.

The separate OASIS step also passes, recording 6/6/4 package checks on
`saved.ods`, `saved.odt`, `saved.odp`. Those are other native ODF round-trip
fixtures, not the four `inspection434` outputs. No #434 native app UI acceptance
or raw-output certification is inferred from that schema step.

## Handoff and limits

`qualification.json` preserves original FAIL and each PASS/SKIPPED/NOT REACHED
boundary. Local non-profile materializations are in
`.local/linux-c1-evidence/selected/`; original whole ZIPs and log are both there
and durably committed under this document's `raw/` directory.

If the integrator later allocates a targeted diagnostic, the missing evidence is
the real Enter event/active target, committed grid selection and A1 value before
and after Enter, followed by save/reopen only after a proven commit. That is a
proposal for resolving this boundary, **not authority to retry** or relax A2.
No new host, patch, test dispatch or browser retarget is started. No local
browser/app/capture/helper resources were opened or left running by this audit.

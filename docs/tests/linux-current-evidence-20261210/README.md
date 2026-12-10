# Existing Linux evidence qualification — 10 December 2026

**PASS for the bounded existing Linux smoke evidence; not complete platform or issue acceptance.**
This is an offline audit of the already completed job, not a new Office execution.
No product changes, installer download, installation, host allocation, GUI operation,
workflow dispatch, issue change, PR, merge, tag or publication occurred in this task.

## Source and original producer

| Binding | Exact value |
| --- | --- |
| Application/main | `ba7df995831e25f3cce9d7881062e13718dbddc3` |
| PR432 producer head | `7fa6bc1b634994b7d73bc1e05f9b7ce86f2d6c9d` |
| Both Git trees | `a7c901fc4462c70667e40012f157b606eccea3c0` |
| Version | `2026.50.1` |
| Original Desktop run | [48366380668, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48366380668) |
| Selected Linux job | [148526357150](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48366380668/job/148526357150), Ubuntu 22.04, SUCCESS |
| Job interval | 9 December 2026, 17:49:45Z–18:06:57Z |

The two commits differ, but their complete Git trees are identical. Package/config
versions and 14 relevant source/fixture Git blobs were checked; see
`raw/source-inventory.json`. Reported native harness SHA
`10be1e73a26e0bbaffabacdb272ca7563c1b9d892df39b203f6e6647dcb50868`
matches the producer's actual Git bytes. Other-platform job success is not
treated as other-platform native acceptance by this audit.

## Original inputs preserved

| Official artifact | Bytes | Whole ZIP SHA256 |
| --- | ---: | --- |
| `16316506805`, native-linux-writer-roundtrip | 1301703 | `2c452bf4e0f25eec9f60ea98cabfb800d7f3ed067b9572ebe92eb434c3f2ded8` |
| `16316621577`, pakketcontrole-Linux | 693 | `e1b2d1dbb23f6d1f518c9f8cbe2222d065b9d841b9c76a19cb361969f52a29ae` |

Both whole ZIPs match the official API digest, size, source/run and upload time
inside the selected successful Linux job. Every member was read with CRC/SHA
verification: 30 native files and one package report. The API expiry is
`2027-03-09T17:49:43Z`; original small ZIPs and API responses are preserved under
`raw/`. The native archive includes 11 synthetic runner-profile files. No such
profile is executed by the audit.

The original job log is also preserved (`raw/linux-job-log.txt`, 696445 bytes,
SHA256 `6f9eb335163303b0953f31d55fff6086f75d2cda2fe53bab14f2d0a0257954c4`).
It corroborates the exact Writer report and the MCP PASS line at 18:06:52Z.
Two initial `gh` captures refused ANSI terminal sequences; the final capture was
written directly to a file, with no terminal escape interpretation.

Local working copies remain under `.local/linux-current-evidence/`. Initial
extraction encountered Windows MAX_PATH inside a deep runner-profile path.
All original bytes were subsequently verified directly from ZIP; 19 non-profile
files were materialized under `native-selected/`. This local extraction limit
is not a Linux product/test failure and did not cause a second artifact download.

## Results and evidence strength

| Check | Qualified result | Retained evidence / limit |
| --- | --- | --- |
| Package inspection | PASS, original CI report | DEB and AppImage extraction/ELF/dependencies/desktop/MIME checks; installers not independently downloaded by this audit |
| Native Writer keyboard/save | PASS, saved bytes independently checked | Real installed DEB, W3C keys and Ctrl+S; exact retained DOCX XML below |
| Writer process reopen | PASS within the original harness contract | Session deletion, no matching process, second distinct PID, Find and unchanged saved SHA are asserted by pinned source and successful report; full PID/exit receipts are not retained |
| Presentation ordinary title saves | PASS, recorded native checks | Three actual canvas/key/save/reopen rounds, one with Undo/Redo; pinned XML oracle and reopened PNGs, but no retained resulting PPTX bytes |
| Presentation retry UI/Ctrl+S | PASS, **synthetic fault control** | Two deliberately injected `api.save` errors, unchanged disk/dirty checks, recovery and reopen; not a natural recurrence or independent cause diagnosis of #403 |
| Presentation section/theme | PASS, recorded native checks | `Technical review` / Ocean UI and disk relationship/color checks, reopen; output file not retained |
| Writer DOCX/ODT visibility | PASS, bounded eventual-readability check | Three expected lines, dark page, screenshot/OCR and source fingerprint checks across reopen; ODT imported copy discarded rather than saved |
| Spreadsheet | PASS, bounded recorded native check | H(last)→H20, boundary announcement, A1=`Rasterproef`, Ctrl+S/XML marker+custom part and restored grid setting; not a formula/Undo/Redo/shape test |
| Installed MCP server | PASS, original source + job log | Native stdio manifest equality, live Writer insertion/read/search/Undo; no save/reopen, raw request/reply transcript or dedicated report retained |

The package report's `installatie_en_native_bediening: niet_gecontroleerd` is
correct **for that report**: it was uploaded before the later native steps. It
does not invalidate the later native reports, nor certify installation on its own.
DEB SHA is `0e8e86ce2f3e6b324b630c8b3ea73ecd2e2196ea02fbe4c61d54f73cb2499d94`
(74323916 bytes). Reported installed executable = extracted DEB executable =
editorbatch executable SHA
`3d2f5a78227059880cb10e3a848b1a2daa651eb66eaff07f1911455dc4b68fe7`.
The different loose-build binary SHA is explicitly recorded; it is not substituted
for the packaged program identity. These are source/report-backed installation
checks, not a new local hash of an installed Linux process.

### Independently verified saved DOCX

The archive retains exactly one Office document: `native-linux-basis/Native Linux roundtrip.docx`.
Its 36902 original bytes hash to
`0c80f2af0f739646846b1865289cfb22d368f9d83542285a38f626bdf8ac339a`,
equal to the original report. ZIP CRC, unique members and all XML/relationship
well-formedness pass. The sole body paragraph is exactly:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

There is one section-properties element and no body table. The document XML SHA
is `dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`.
This verifies the retained output independently; the original pre-save synthetic
DOCX is not retained, so its reported input SHA is not independently recomputed.

### Static PNG observations

Six original PNGs were visually inspected without launching any app/capture:
Writer reopened Find shows the marker and one result; Presentation `dia-2-heropen`
shows `Een mooi`; retry reopen shows `Een mooi boek`; Writer DOCX first-open shows
all three expected lines; ODT first/later reopen images show the three expected
lines. The ODT report's **initial detector result remains false**, followed by
eventual success at 0.89 seconds. No first-frame guarantee or new product failure
is inferred from that detector result. Font-substitution notifications are
visible; these screenshots do not certify original-font/layout fidelity.

## Lifecycle and coverage limits kept open

- Writer basis closes using WebDriver DELETE, then checks matching-process absence
  and different reopen PID. This proves the harness's full-process boundary, not
  an explicitly requested normal UI quit with independently captured exit code 0.
- Editorbatch uses JS DOM clicks for window close (and several toolbar controls),
  `/proc` executable/argument ownership and disappearance before DELETE. It does
  not retain process start identities, actual wait statuses or a no-forced-signal
  receipt. Its Spreadsheet focus/selection setup uses DOM `focus()`/`select()`.
  Keyboard/persistence results remain useful; a fully physical pointer/focus
  acceptance claim would exceed this evidence.
- MCP is an intended stdio tool route, not native keyboard/pointer proof. It can
  terminate the process on shutdown timeout, does not assert exit status, and
  does not explicitly isolate its app profile via XDG variables.
- Only one actual DOCX is retained. Editorbatch PPTX/XLSX/ODT disk assertions
  executed in temporary files that were removed. Their output hashes and PNGs
  support the recorded tests but cannot replace independent raw-output XML audit.
- AppImage operation, six app-only standalone installations, full #398/#399
  nine-reference/table-caret matrix, #380 geometry, #397 invalid/cancel transport
  guard and other #30 format routes are **not established by these two artifacts**.
  This does not claim they were never tested elsewhere. Browser/Windows/macOS
  acceptance is outside this sole Linux qualification scope.

No independent product FAIL was reproduced in this audit. Evidence gaps remain
OPEN; no issue status or previous failure was changed.

## Bounded follow-up proposal — disabled, not allocated

If the integrator requires independent retained-XML and normal-quit acceptance
beyond the existing smoke, the smallest useful supplement is **one** disposable
Linux host on the same verified package/source. Reuse valid checks and add only
a single Presentation title/edit/save/fresh-reopen case plus one Spreadsheet
cell/formula/Undo/Redo/save/fresh-reopen case. Retain input/output OOXML, actual
PID/start/executable identities, real UI quit + owned wait-status/no-signal
receipts, focus/key records and cleanup. Bound preparation/native/cleanup/upload
inside a new explicit 25-minute allocation; stop on ambiguous input/save/lifecycle.
No injection should be used for the ordinary save acceptance case. Existing
synthetic retry coverage can remain unchanged as a separately labelled control.

This proposal has **no workflow, nonce, allocation or execution authority**.
The integrator decides whether the extra acceptance is needed and checks overlap
before assigning it. No broad rerun, installer fetch or implementation is started.

## Reproduce the offline audit

With the two source commits available as Git objects, from the repository root:

```sh
python docs/tests/linux-current-evidence-20261210/qualify.py
```

`qualification.json` is the recorded offline result. The script only reads
the retained small inputs and pinned Git blobs; it does not operate Office.

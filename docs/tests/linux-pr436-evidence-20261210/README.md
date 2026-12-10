# PR436 Linux qualification — 10 December 2026

**PASS for this bounded successful Linux execution, with the evidence limits
below.** This qualifies the new PR436 codepoint separately from the retained
C1 failure. No new host/build/browser/native input, harness correction, issue
change, second PR, main merge, tag or publication occurred in this audit.

## Exact source and producer

| Field | Binding |
| --- | --- |
| Application | `0be1dd258d75c10cc030fa4bc3d7ecc304bc0300` |
| Complete tree | `388f49ab8f8e81bbc7f34a009fbb5ee928d79ff1` |
| Version | `2026.50.1` |
| Desktop producer | [48531487600, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48531487600) |
| Selected Linux job | [149099757871](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48531487600/job/149099757871), Ubuntu 22.04, SUCCESS |
| Job interval | 10 December 2026, 11:03:48Z–11:30:02Z |

Run/job/source/attempt conclusions, artifact provenance and upload times inside
the selected successful job are bound by original API bytes. Native report source,
harness commit/tree and harness SHA match the actual PR436 Git bytes. Thirteen
relevant source/fixture blobs were qualified; `raw/source-inventory.json` records
their Git identities and hashes. No old C1 result is substituted for this run.

## Original inputs

| Official small artifact | Whole bytes | Whole ZIP SHA256 |
| --- | ---: | --- |
| `16400538862`, native-linux-writer-roundtrip | 1241630 | `aea6adcda28bd89af7515505f83095dd714e8b128d23829658c4ae3bbdd78afb` |
| `16400013743`, pakketcontrole-Linux | 695 | `2c0dfe9b5225769bb4e2c72b5e384baf8ed1d30617fef9933da1badca5dd91fa` |

Each small artifact was downloaded **once** and fully checked against official
digest/size/source/run. All 34 native and one report member CRCs/SHA checks pass;
duplicate/path/symlink/expanded-size checks also pass. Originals, inventories and
APIs are preserved under `raw/`; official expiry is `2027-03-10T11:03:46Z`.
The original job log is 726651 bytes/SHA256
`1c9d1c88249036a15ba7c621936ddd3dae2824018a832bb322a2a3e86eda2328`.

Office artifact **`16400802853` remains metadata only**: 225948598 bytes,
SHA `a06372822cc287e52f5c1e5ffe58ead6c19301676c04608dade5eb66a89a40aa`.
It was not downloaded, extracted or executed by this audit.

## Package and native checks

The original package report records successful DEB/AppImage extraction, version,
dependencies, ELF/library, desktop/MIME and no-nested-LibreOffice checks. DEB:
74325354 bytes/SHA
`6f3050ca7910dd3dfa71986405128fabf4299a76a37e29ec6e70e879efa5c361`.
Its hash equals the native report's installed input package. Extracted DEB
executable = installed executable = editorbatch executable SHA:
`2deaed78569a9101b280a7d4b0750e3eb0a564151c3e296cae972dc3421314c5`.
This is the original source/report-backed installation chain, not a new local
Linux installation or independently reread running ELF. The different loose-build
binary hash is retained and is not substituted for the DEB payload identity.

| Actual original stage | Qualified result / limit |
| --- | --- |
| Writer DEB native keyboard/edit/Ctrl+S/process reopen | PASS within the pinned harness; retained DOCX independently audited below |
| Three ordinary Presentation title save/reopen rounds | Recorded PASS, third includes Undo/Redo/save; raw output PPTX not retained |
| Two Presentation save-retry controls | Recorded PASS for deliberately injected save errors, not a natural #403 reproduction |
| Presentation section/theme | Recorded PASS, Technical review / Ocean and reopen |
| Writer DOCX/ODT readability | Recorded eventual PASS, source fingerprint and open/reopen checks |
| Spreadsheet | Recorded PASS through H20/A1 input, actual Ctrl+S/XML marker+grid-setting checks and reopen |
| Installed native MCP | Recorded PASS: manifest, actual Writer insertion/read/search/Undo; no save/reopen assertion or raw transcript retained |

The only explicit retained Office output is the Writer DOCX: 36899 bytes/SHA
`67118a55fdef3c87d5bd7fda4075f1850a2ec5ed893b919c4ee84a05f8a19fa5`.
Independent ZIP/XML parsing confirms all 16 XML/relationship parts are well formed
and the sole body paragraph is exactly:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

Document XML SHA is
`dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`.
Editorbatch saved PPTX/XLSX/ODT packages are temporary files, not retained actual
outputs that this audit could independently parse. Its successful runtime XML
assertions and PNGs therefore remain explicitly **recorded checks**.

The MCP log's PASS appears at 11:29:58Z. Its actual installed-app stdio route is
not a keyboard/pointer proof; the harness may terminate on shutdown timeout and
does not preserve an exit-status or protocol transcript. Writer basis uses
DELETE/process absence/different reopen PID, not actual normal UI quit + wait0.
Editorbatch uses JS UI-close clicks and `/proc` disappearance before DELETE.
No normal-quit/wait-zero/no-signal receipt is invented from those assertions.

Static inspection of the retained reopened Writer Find PNG confirms the marker
and one result. ODT initial-open and eventual-open PNGs show the intended three
lines, while the initial detector result stays **false**, followed by eventual
PASS after 1.54 seconds; reopen passes after 0.71 seconds. No first-frame or
font/layout fidelity claim is inferred. No live app/capture was started here.

## #434: real Rust cases and retained-output boundary

The job builds locked `packages/odf` / example `omzetten`, then executes the
native OpenDocument group with that binary. Original log lines 1974–1976 record
**15 tests PASS**, explicitly including both #434 ODS and ODP tests. Their
parameterized loops exercise four variants: ODS/ODP × large/small metadata.

Those tests use the actual Rust converter and production import/destination
policy. They disable external-converter lookup, verify the expected numeric 42
or `Preserve masters`, preserve input bytes, require warning IDs and an editable
XLSX/PPTX copy, clear original work-file/fingerprint and require Save as.
However, their Tauri IPC and save transport are **stubbed**. This is native
converter execution plus production policy, not an installed Tauri window,
native file picker or physical source-file-overwrite test.

The source writes `inspection434-*.ods/odp/xlsx/pptx/json` under
`.local/native-odf-proof`, but the upload only retains native-linux-basis and
native-editorbatch. None of the four cases' original/output/JSON files is present
in the small artifacts. Their actual output hashes/XML cannot be independently
audited here. Opaque runner-profile caches are not substituted for canonical
output evidence. The separate schema step records 6/6/4 checks on
`saved.ods`/`saved.odt`/`saved.odp`, which are other ODF round-trip cases, not those
four inspection434 outputs.

## Preserved old failure and handoff limits

C1 `d4ae9aeb…` / run `48520507938` / Linux job `149061756918` remains FAIL on the
name-box A2 predicate after Enter. Its cause is still **unknown**. This new
codepoint completed that one Spreadsheet probe; that is not proof of a fix,
causality or absence of intermittence in the old run. No old failure is erased,
and the separate C1 six-route Paste Special proofs are not retargeted to PR436.

`qualification.json` preserves the scoped PASS, original step conclusions and
all limits. Small whole ZIPs/APIs/log are durably committed, with local selected
copies under `.local/linux-pr436-evidence/selected/`. AppImage native operation,
standalone apps, other-platform native acceptance, P5/general release approval
and the main decision remain outside this task. All local work was read-only
qualification plus proof files; no local GUI, capture or helper was left running.

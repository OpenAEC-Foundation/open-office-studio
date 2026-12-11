# C2 Linux retained-evidence qualification — 11 December 2026

**PASS for this bounded evidence audit.** The installed-DEB smoke and editorbatch
are recorded successful on this exact C2. Only the retained Writer DOCX output
can also be independently checked as an actual Office file here. This does not
certify every native acceptance criterion or resolve historical failures.

This docs-only task reused existing local bytes. It performed no artifact/API
GET, large Office download, install, app/browser/GUI/input, host/CI/build, harness
change, issue change, merge, tag or publication. No prior result is retargeted.

## Exact source and producer

| Field | Binding |
| --- | --- |
| APP | `55944b6442c90074f53e9c02659993582a575710` |
| Tree | `daa88666552ce6194da294643d77d0e9c0b1616a` |
| Version | `2026.50.1` |
| Desktop | [48761149346, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48761149346) |
| Linux | [149901111623](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48761149346/job/149901111623), SUCCESS |
| Selected job interval | 11 December 2026, 10:10:48Z–10:36:21Z |
| Native environment | Installed Tauri DEB, Ubuntu 22.04 / Xvfb / WebKitGTK 2.50.4 / tauri-driver 2.1.0 |

The original local APIs bind source, run, attempt and upload times inside the
selected job. Source Git bytes of the workflow, three native scripts, fixtures
and AGENTS are inventoried in `qualification.json`. The native report's harness
SHA matches the current immutable Git blob:
`10be1e73a26e0bbaffabacdb272ca7563c1b9d892df39b203f6e6647dcb50868`.
The task branch starts at explicitly assigned C2; it does not fetch or substitute
another main tip. Main and CI decisions remain with the integrator.

## Original small archives independently verified

| Artifact | Bytes | Whole ZIP SHA256 |
| --- | ---: | --- |
| Native `16511749813` | 1242115 | `9a6fc6c614a605706a2ed32e7a9403dc660e8cb0ecd60695e394fb04d98dbe8a` |
| Package report `16512640642` | 694 | `3997e294b54707652de83e4ad1f70228bf9f67feb16bfaf8bcf5da2556c81112` |

Both archives were read from the integrator's existing
`.local/integration-20261211/c2-desktop-evidence/{linuxNative,linuxReport}`.
The whole ZIPs and original API/member/whole receipts are copied byte-for-byte to
`raw/`. Expiry is `2027-03-11T10:10:45Z` in the preserved metadata.
All 34 + 1 members were read directly from the original archives and independently
CRC/SHA checked against the root inventories, with duplicate/path/symlink and
expansion checks. Root's partial Windows extraction and long-profile-path failure
are preserved untouched. No full extraction was repeated; that filesystem limit
is not an archive CRC failure or an application failure.

## Package and actual retained Writer bytes

The package report records DEB/AppImage extraction, version, architecture,
dependencies, ELF/library and desktop/MIME checks. Its
`installatie_en_native_bediening: niet_gecontroleerd` applies to that earlier
package-inspection step; the subsequent native steps have separate evidence.
The report does not supply cryptographic package-signature acceptance.

DEB: 74329276 bytes, SHA
`3172d38ddc627c8d3944089df6d2156a279a17fe8b33bf75ce071ea11841fd33`.
It matches the native report input. Extracted DEB executable = installed executable
= editorbatch executable SHA:
`acabfb8cc9fba41e0bcbaa00dbd6a12e90b8a57cec2940c838a64d1219cc97c4`.
The loose build executable has a separately recorded hash; it is not substituted
for the installed one. This chain is original report/source-backed evidence,
not a new independent read of installed ELF bytes or of an installer here.
The large Office archive and installers were not downloaded or independently
hashed in this audit. AppImage packaging is recorded; native AppImage use is not.

The only explicit retained Office output is
`native-linux-basis/Native Linux roundtrip.docx`: 36900 bytes, SHA
`24d8b30198a28bea280115d64e9dfb867031b3b3b8330592b757083272bcd6b6`.
It matches this run's `savedSha256`. Independent inspection checked all 17 ZIP
members, 16 well-formed XML/relationship parts, one section and no body tables.
Its sole body paragraph is exactly:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

Document XML SHA:
`dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`.
This was computed from this archive's actual bytes. The initial edited-input file
is not retained for an independent pre/post whole-package comparison.
The reopened-Find PNG visibly shows that marker and one result. Its font
substitution notice prevents a font-fidelity inference.

## Recorded native results and retention limits

| Check | Qualification |
| --- | --- |
| Writer edit / Ctrl+S / fresh-process reopen | Recorded PASS; source-enforced keys, one PID then different reopen PID, exact saved marker; retained output independently checked |
| Three Presentation title edit/save/reopen rounds | Recorded PASS, including one Undo/Redo round; actual resulting PPTX not retained |
| Two Presentation save-retry cases | Recorded PASS with deliberately injected API save errors; not natural #403 reproduction |
| Presentation section/theme | Recorded PASS; independent output XML unavailable |
| Writer DOCX/ODT visibility | Recorded timing/detector results plus retained PNGs; not full format/layout acceptance |
| Spreadsheet H20/A1 marker/save/grid-state reopen | Recorded PASS; raw resulting XLSX not retained |
| Installed MCP | CI step SUCCESS and pinned script only; no protocol transcript/raw job log supplied or fetched |

ODT `heropen-eerste: false` is preserved, with eventual successful visibility at
1.52 seconds. Static inspection shows the three intended lines in both reopen
PNGs; the initial view still shows styles loading. This is not a first-frame
pass, nor independently established cause of the detector result. DOCX recorded
open/reopen times are 1.08/0.87 seconds; ODT open is 0.74 seconds.

The source reads actual saved PPTX/XLSX during the run, but those temporary files
are absent from the archive. Profile databases/caches are not substitutes for
retained canonical Office outputs. MCP verifies stdio manifest/edit/read/search/
Undo; it does not save/reopen, isolate its profile explicitly, or retain an
exit-status assertion/transcript. No stronger MCP result is inferred.

## Lifecycle, signatures and remaining acceptance

Writer basis uses DOM focus then real W3C keys, session DELETE and process absence,
followed by a distinct reopen PID. `ownedApplicationClosed: true` is retained.
It does not retain normal UI quit + owned wait-status zero + no-signal receipts.
The pre-save key trace precedes the actual Ctrl+S; it is not post-save delivery
telemetry. Successful editorbatch contexts use JS UI-close clicks and `/proc`
disappearance before DELETE. Several toolbar controls and Spreadsheet focus use
DOM calls. These prove narrower automation routes than physical-pointer/manual
acceptance. MCP may terminate on timeout and does not assert wait status.

Linux build/package success does not certify Linux package signatures,
Windows Authenticode, macOS signing/notarization, native standalone apps,
other platforms, every issue's acceptance criteria or a release. This small
ASCII-marker smoke does not qualify the C2 large-paste/performance/Unicode
workloads. The historical C1 failure and its cause remain preserved; this source's
successful run alone does not establish that old failure's cause or resolution.

`qualification.json` separates independent byte/XML observations, recorded checks
and unproven boundaries. No new tests are proposed or started by this audit.
Only three selected static PNGs were materialized under
`.local/linux-c2-evidence/selected/`; all original proof remains in the raw ZIP.
No app, browser, capture, helper, server or host was opened or left running.

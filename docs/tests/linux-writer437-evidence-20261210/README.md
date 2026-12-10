# Writer #437 / PR438 — Linux retained-evidence qualification

**PASS for the bounded installed-DEB smoke evidence at this new runtime source.**
This is not the large-paste/performance A/B acceptance for #437. That remains
with the designated operator. No C1, PR436/0be or Paste Special result is borrowed
or retargeted to this source.

This task only reads existing local bytes and writes proof documents. No extra
GET (including job logs), app/code/harness change, GUI/input, build, CI/host,
new agent, second PR, main merge, tag or publication occurred.

## Source and original producer

| Field | Exact binding |
| --- | --- |
| Candidate | `06463900c679f0c2780006999f639f19dbdde215` |
| Tree | `1a641900267f261000bb933d31d55b801e47613c` |
| Base main | `9d58401a8ea582a8c2dfdbc80e4e46a966bb2d23` |
| Version | `2026.50.1` |
| Desktop producer | [48549927321, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48549927321) |
| Selected Linux job | [149163891544](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48549927321/job/149163891544), Ubuntu 22.04, SUCCESS |
| Job interval | 10 December 2026, 12:51:21Z–13:17:17Z |

Original API bytes bind run/job/source/attempt and small artifact uploads to the
selected completed job. The native report binds the same source/tree, harness
commit and actual harness SHA. The source delta from main is the Writer source
overlay/build metadata, the two replacement WASMs and supporting proof/docs;
this evidence branch adds no application or harness changes.

## New source cores independently checked

| Candidate source file | Bytes | SHA256 |
| --- | ---: | --- |
| `vendor/tekstengine/docx_edit_bg.wasm` | 24563803 | `1db32dd84eeae175faba0d3c8cf7b417548bcabb9eff658b4c12161a70336ae1` |
| `vendor/tekstengine/docx_layout_bg.wasm` | 4373500 | `f561f484eae3b4a02f39fb3df7b389c7ca15ba30625a414ab1cd6572dbfdfc81` |

Here “source file” means the candidate's checked-in replacement binary, not a
previous runtime. Each existing local file equals its immutable Git blob and
the size/SHA in `patches/tekstengine-nootnummering.json`. The compatibility plugin
checks patch/core metadata and is wired into the production frontend build.
The separately qualified 127 Rust/ABI checks are referenced by that metadata;
they were **not rerun or independently re-audited** in this task.

The installed executable/payload chain below is retained, but the proof archive
does not contain independently extracted embedded WASM bytes. No such extraction
or independent runtime-WASM hash is claimed from a metadata-only installer.

## Existing small archives only

| Artifact | Whole bytes | Whole ZIP SHA256 |
| --- | ---: | --- |
| Native `16410405891` | 1242207 | `64227ff020934135e6c67d752ee45feb63e186f5182e3fea65ff4d2cd64b59e6` |
| Linux report `16409871302` | 693 | `5da36a567159f85bf74e4708203533c4ddab9779f217c9681f5a8c272d8a7dc4` |

These are exact copies of the integrator's existing
`writer437-linux-native/original-proof.zip` and
`writer437-linux-package/original-proof.zip` under `.local/integration-20261210`.
Whole sizes/digests, all 34 + 1 member CRCs/SHA, safe paths, duplicate names,
symlinks, expansion bounds and upload times inside the selected job were checked.
Original ZIPs/APIs and inventories are preserved under `raw/`; artifact expiry is
`2027-03-10T12:51:18Z`. No archive or API was fetched again.

Large Office artifact `16410455423` is **metadata only**: 225949782 bytes/SHA
`ab440d617b84e82d90490be4bfcf2eee3cb57b9333ef04883e7a060eb784274b`.
It was not downloaded, installed or extracted by this task.

## Package, native behavior and independently retained output

The original package checker reports DEB/AppImage extraction, version,
dependencies, ELF/library and desktop/MIME checks. Its report precedes the
native UI steps; its `installatie_en_native_bediening: niet_gecontroleerd`
applies to that package inspection alone.

The DEB is 74326568 bytes/SHA
`e7f1a48badc4df9ee736469f586220c0cc90743a66d7609b1c89e4cac1df77df`.
This equals the native report's installed input package. Extracted DEB executable
= installed executable = editorbatch executable SHA:
`b71661d7bbe7387a8e3e95da9c8c79a743a0269e87aae872cf0d43c8220d0f5a`.
This is the original source/report-backed installation chain, not a new local
Linux installation or direct independent read of `/proc`/installed payload bytes.

| Check | Evidence strength |
| --- | --- |
| Native Writer input / Ctrl+S / full-process reopen | Recorded PASS, installed Tauri/WebKitGTK and actual keyboard; retained output independently audited |
| Presentation title edit/save/reopen, three rounds | Recorded PASS, including one Undo/Redo round; resulting PPTX not retained |
| Two Presentation save-retry cases | Recorded PASS, deliberately injected save failures; not a natural #403 reproduction |
| Section/theme, Writer DOCX/ODT readability | Recorded PASS in `resultaat.json`; source-enforced disk/UI assertions |
| Spreadsheet H20/A1 edit/save/grid-setting/reopen | Recorded PASS; raw resulting XLSX not retained |
| Installed MCP | Selected CI step SUCCESS plus pinned script contract only; no raw job log or protocol transcript supplied/fetched |

Only one explicit actual Office output is retained: `Native Linux roundtrip.docx`,
36898 bytes/SHA
`44f15846ed38d242b2873a32949156adef441ae7ec70d42c839581c156bfd24f`.
Independent parsing checks ZIP CRC/unique members, 16 well-formed XML/relationship
parts, one section and no body table. The sole body paragraph is exactly:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

Document XML SHA is
`dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`.
The saved package hash matches this run's report. The initial edited-input package
is not retained for an independent pre/post ZIP-byte comparison.

Static inspection of this run's reopened-Find PNG confirms the marker and one
result. ODT reopen detector **initial false** is preserved; eventual readability
passes after 1.53 seconds, while ODT initial-open passes after 0.75 seconds.
Both retained ODT reopen PNGs show the intended three lines. This does not certify
first-frame, font or page-layout fidelity. No live app/capture was started here.

## Lifecycle and acceptance limits

Writer basis uses programmatic DOM focus followed by actual WebDriver keys,
session DELETE/process absence and a different reopen PID. It records
`ownedApplicationClosed: true`; it does not retain normal UI quit + actual owned
wait-status zero + no-signal receipts, nor physical-pointer focus acceptance.
Successful editorbatch contexts use JS UI-close clicks and `/proc` disappearance
before DELETE. MCP's source can terminate on timeout, does not assert wait status,
and does not test save/reopen. No stronger lifecycle claim is inferred from CI
SUCCESS or the recorded booleans.

This small ASCII-marker/visibility smoke is not a measurement of the #437 large
paragraph paste workload, Unicode indexing matrix or its speedup. The actual
performance A/B and separate Rust/ABI evidence remain with their owners.
The full native batch is recorded successful **on this new point**; old C1
failures and their unresolved cause are not declared fixed. Prior six-route
Paste Special, PR436/native results and other-platform/release results are not
borrowed for this new runtime.

`qualification.json` distinguishes independently checked bytes/XML from recorded
checks and missing evidence. The proof-only branch preserves all original small
inputs. Local selected files remain under `.local/linux-writer437-evidence/selected/`.
No local browser/app/recording/helper resource was opened or left running; main
and release decisions remain exclusively with the integrator.

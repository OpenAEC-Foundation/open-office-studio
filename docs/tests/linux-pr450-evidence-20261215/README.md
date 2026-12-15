# PR450 Linux failure qualification — 15 December 2026

**Original Linux result remains FAILURE.** The concrete observation is a timeout
of the name-box-value predicate after intended ordinary Enter. Product cause,
delivery/focus failure and a new regression are not established. This read-only
audit preserves earlier successful subsets without turning the whole job green.

## Exact original inputs

| Field | Binding |
| --- | --- |
| APP | `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea` |
| Tree | `c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb` |
| Version | `2026.50.2` |
| Desktop | [49522769341, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49522769341), completed FAILURE |
| Linux | [152466369121](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/49522769341/job/152466369121), 10:50:11Z–11:15:08Z, FAILURE |
| Native archive | `16870294595`, 1256869 bytes, SHA `a74e9d9aa0896983d35088a7e829c364172e8f5a18c336f12c3be16a2d5f2602` |
| Report archive | `16871078235`, 694 bytes, SHA `bcaba3788e693ae6305bb5c33aeec7c618ba6eac4355582ee3f2f80db1ad56d6` |
| Original job log | 720909 bytes, SHA `4da844d1dff3260fde4f353ea6273bcfe39c38fbcd80135eeae24e32b76d02a9` |

Only the integrator's existing local small ZIPs/APIs/log were read, under
`.local/integration-20261215/candidate3-project-checks`. Whole sizes/SHA, all 30+1
member CRCs/SHA, unique safe paths, no symlinks, expansion bounds, source/attempt
and upload times inside the selected job independently match. Original bytes and
metadata are preserved in `raw/`; artifact expiry is `2027-03-15T10:50:09Z`.
No GET, full extraction, large Office download, installation, new test, driver,
build, CI, host, GUI, app, clipboard, capture or product/harness edit was performed.
The task starts at the explicitly frozen candidate, not another main tip.

Package checks recorded the DEB (74328412 bytes, SHA
`36a5c5a2c1e542b9c44edeae90714123502f6d212661cda302a29efba7fa64d1`)
and AppImage structure/ELF/dependencies/desktop MIME checks. The native report's
DEB input matches that report. Packaged payload = installed executable = native
batch executable SHA `70b04fafd9e5ce638c8d601e546c46d4bf5a8b1b8888ef19e09084b2ea75f685`.
This is the retained report/source-backed chain, not a new independent extraction
or a direct read of a running ELF. The package report's earlier
`installatie_en_native_bediening: niet_gecontroleerd` is scoped to package checks.
It does not certify signatures, AppImage native use or other OS release approval.

## What failed, and what was not measured

At 11:15:06Z the original log records
`main:497 -> rekenblad:423 -> wacht:34`, ending in
`RuntimeError: De invoer in A1 is nog niet vastgelegd.` and exit 1.
The source's preceding H20, last-row announcement, Ctrl+Home/name-box A1,
formula-field focus and full draft `Rasterproef` checks did not raise. It then
requested ordinary WebDriver Enter and waited up to the existing 45-second loop
for `.rekenblad-naamvak.value === "A2"`. That predicate never returned true.
The individual read transport has its existing 60-second timeout; this audit does
not change either timeout or infer precise scheduling from those bounds.

The name-box value is not independent proof of committed cell selection. The
actual failed-poll value, current active element, received Enter/modifiers,
committed mirror selection, cell/model state, failure DOM or failure PNG are not
retained. A1 might have committed without the expected name-box transition; that
possibility is neither proved nor ruled out. No ignored-key, crash, lost data,
serializer failure, bad cell value or save failure is established here.

`Raster.xlsx` was initially created in the temporary directory, including 1 MiB
of padding in styles.xml, before input. The Ctrl+S line 424, saved marker check,
Spreadsheet reopen and `rapport["xlsx"]` return were not reached. No actual
Raster.xlsx is in the archive. Consequently disk state, dirty state and saved
Spreadsheet values cannot be independently checked from these retained files.

## Historical helper and #448 boundary

The complete native batch helper is byte-identical to C1 APP
`d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`:
SHA `beed456446a145529bb1080c9ed3f3e6b4f52a549fb01bf9716fd59910a22071`.
The Writer-basis helper is also byte-identical. C1's preserved original job log
was reread from proof commit `880ca0b7e5daa95884a14d1d0512d2f343bb2832` and
its SHA verified: the same predicate failed before Ctrl+S. This is the same
observed symptom, not proof of the same cause or of absence of a C3 interaction.

The #448 handler source equals product49c2 exactly. Its entire keyboard hook is
also byte-identical to C1 (SHA in `receipt.json`). For actual ordinary Enter with
Ctrl/Meta/Alt false, `ctrl === e.altKey` is true and it returns before preventing
the event or calling `vulSelectie`. The native controller requests `toetsen(Enter)`
with `ctrl=False`; every actions batch is followed by DELETE /actions.
However no actual modifiers/target receipt is retained at failure, so this is a
source/intended-request qualification, not proof of received flags. Neither
native #448 Ctrl+Enter acceptance nor a causal #448 regression is claimed.
The separate approved #448 product/consumer branches remain unchanged.

## Preserved subsets on this exact point

| Subset | Evidence qualification |
| --- | --- |
| Writer basis edit / Ctrl+S / fresh-process reopen | Recorded PASS; retained output independently parsed |
| Three ordinary Presentation title rounds | Recorded PASS including one Undo/Redo round, same saved hashes and reopen PNGs; PPTX files not retained |
| Two Presentation retry controls | Recorded PASS with deliberately injected save errors; no natural #403 finding or research |
| Presentation section/theme | Recorded Technical review/Ocean/reopen PASS; actual PPTX not retained |
| Writer DOCX/ODT visibility | Recorded all first-detector true, times DOCX 1.07/0.86s, ODT 0.77/0.49s; PNGs retained |
| Spreadsheet | Input/selection predicate FAIL; save/reopen not reached |
| Installed MCP | SKIPPED after the batch failure; no previous-source pass borrowed |

Only one canonical Office output is retained: Writer DOCX, 36899 bytes, SHA
`1a67d5c6e6abb2594ef93755c5635e55ff6750eab2c8cbd582549ee246d83aff`.
It matches this report. All 17 ZIP members/16 XML or relationship parts pass CRC
and parsing; exactly one section, no body table, and the sole paragraph is:

```text
NATIVE_LINUX_SAVED_MARKER Synthetic native Linux document.
```

Document XML SHA is
`dcda4c6960b3bfb165b13d9c342c6e8ac408c5b8ae4ed5b242a549c0c2d11923`,
computed from this ZIP, not borrowed. This run's Find PNG shows that marker and
one result, plus a font-substitution notice. No full rendering fidelity is claimed.

## Cleanup and next decision

Writer basis records `ownedApplicationClosed:true`, DELETE session/process absence
and a distinct reopen PID, not owned wait0/no-signal receipts. Successful batch
contexts execute UI-close through JS and check `/proc` disappearance before
session DELETE. On the Spreadsheet exception at the contextmanager yield, those
normal after-yield UI-close checks are skipped; its finally performs session
DELETE, followed by outer driver terminate/Popen cleanup and temporary-directory
cleanup. Actual app PID/start/wait0/no-signal/remaining WebKit-tree receipts at this
failure are absent. Job completion alone is not stronger normal-exit evidence.

`proposal.md` contains only the smallest proposed missing receipts for this
existing batch. No identical retry, new allocation/driver, expectation weakening,
product patch or #403 investigation is authorized by this audit. Actual browser
and other OS statuses communicated by the integrator are outside this Linux-only
independent qualification. The #448 ordinary/modified Enter distinction remains
explicit rather than borrowing a platform pass.

Local audit resources: none started or left running. Original unpacked inputs were
untouched. Own source and QA branches remain safe. Today's hard stop is **15:00
CET (14:00Z)**, wind-down 14:40, evidence/cleanup by 14:50; no automatic resumption.

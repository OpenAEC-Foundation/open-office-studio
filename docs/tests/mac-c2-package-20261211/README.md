# C2 macOS producer evidence — 11 December 2026

The retained evidence supports a bounded native open/render smoke result for
`55944b6442c90074f53e9c02659993582a575710`, tree
`daa88666552ce6194da294643d77d0e9c0b1616a`, version `2026.50.1`.
It does not establish native editing, saving, normal quit/reopen, clipboard
acceptance, or release signing. Strict bundle signature verification **fails**.

## Exact evidence and source

- [Desktop run 48761149346, attempt 1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48761149346),
  Mac job `149901111161`, completed successfully at `2026-12-11T10:30:09Z`.
- Original artifact `16511653410`, `pakketcontrole-macOS`, **1,302,720 bytes**,
  SHA256 `27d5ee9d02ee8b6d18fb6f443fe6355c7349f2d4d65f3c7f5103d1b4f1f68a45`,
  expires `2027-03-11T10:10:45Z`. The complete ZIP is preserved here.
- Offline verification reread all 26 unique, safe ZIP members with CRC checks;
  compared every unpacked byte and the coordinator's member manifest; checked
  retained raw command stream lengths, base64, UTF-8 and SHA256; and decoded
  the original Info.plist. See [audit.json](audit.json), [index.json](index.json)
  and the unchanged official metadata in [raw](raw).
- PR #441 API head, job head and the producer's actual Git HEAD/tree match the
  candidate above. The event-context `GITHUB_SHA` is separately recorded as
  `4c1920118246d54ba8214b7521d3e41441f96d47`. The workflow explicitly checks out
  the PR head; event-context and actual checkout are not treated as identical.
- Artifact creation at `10:30:04Z` follows upload-step completion at `10:30:03Z`
  and precedes job completion. The checked interval is its own upload start
  through job completion, after the relevant gates, with exact artifact/run/
  job/attempt/source binding. No clock-skew explanation is inferred.

## Bundle and signing result

Info.plist identifies `org.openaec.office-studio`, executable
`open-office-studio`, version `2026.50.1`; its SHA256 is
`97a8ade645c9c2fc0b2d25ba96cec6f8a2b70cb13e32ff7ffaafe1914ae4f8c4`.
The decoded 32-extension map matches the association report.

The producer reports ARM64 Mach-O size **80,266,304 bytes**, SHA256
`3850a3cf3b1d08289c80caeaff553fe43b096f88bf156efc9060f13f4f4b13df`.
This hash joins the seven-entry bundle inventory, whose canonical SHA256 is
`272aa78c8096c3088cb500fc24d5888d33b2feca80b8c1bd9afedb625bc8f467`.
Before/after inventories match during the identity collector's read-only
interval. The full Mach-O was not downloaded or locally rehashed; this is a
producer-reported identity with internally checked joins. Extended attributes
and a post-native bundle inventory are not present.

`codesign --verify --deep --strict` returns **1**:
`code has no resources but signature indicates they must be present`.
Display returns 0 with `adhoc,linker-signed`, unbound Info.plist, no sealed
resources and no TeamIdentifier. Raw full candidate CDHash is
`dc6b27c13eba6ff4a21af4bf766ad89a7d6e800b63e9ee05be62f11d4b963885`;
the summary's empty `CDHashFull` array is not substituted for the raw line.
This is **FAIL_UNSEALED_CI_LINKER_SIGNATURE**, not valid signed-bundle,
Developer ID or notarization acceptance. Entitlements, Gatekeeper and staple
checks are not retained, so their success or grant absence is not inferred.

## What actually ran

The producer uses the built `.app`, not an installed DMG. Source-qualified
`open -a` routes process a synthetic XLSX filename containing spaces and `%`,
then a DOCX in the running app. Both retain unchanged source hashes and a
single-process assertion; the reports do not retain their initial PIDs or a
raw receiver acknowledgement.

Four subsequent Writer observations have distinct process IDs and readable
original final window PNGs, independently viewed during this audit:

| Input / phase | PID | First fully readable sampled window | Previous process stop |
| --- | ---: | ---: | --- |
| DOCX / open | 38555 | 7.79 s | NSRunningApplication.terminate |
| DOCX / reopen | 38897 | 11.81 s | NSRunningApplication.terminate |
| ODT / open | 39688 | 12.63 s | NSRunningApplication.terminate |
| ODT / reopen | 40061 | 8.04 s | SIGTERM |

DOCX shows `Winter morning`, `Silver lantern`, `Garden window`; ODT shows
`Spring garden`, `Open window`, `Morning light`. Both ODT images visibly
describe conversion to an unsaved DOCX copy. All four initial captures are
reported unreadable. DOCX reopen's **first ribbon** sample at 5.17 s still has
`documenttekst=false`; the body/ribbon qualification is the later 11.81 s
sample, whose exact PNG hash matches the retained final image. The raw report
is preserved without changing either observation. These are sampled timings,
not an A/B performance comparison. Missing overwritten intermediate image
hashes are explicitly listed in the audit.

The unchanged helpers use AX window size/position setters, a temporary dark
preference and casefold/whitespace OCR checks. This smoke evidence therefore
does not satisfy the stricter live focus/HID/edit/save test contract. See
[producer route](../../../scripts/proef-macos-openen.py),
[OCR/generator](../../../scripts/writer_glyphs.py) and
[native window helper](../../../scripts/writer-glyphs-macos.swift).

## Remaining boundaries

**PASS, bounded:** source/API/artifact/stream integrity; recorded Info and
inventory joins; extension map; actual LaunchServices smoke; four Writer
open/render observations; producer reports its own app processes closed.

**FAIL:** strict bundle codesign, as retained above.

**NOT RUN / not established:** current native edit/delete/Undo/Redo,
clipboard/paste, saved-byte oracle, Command-Q, saved-output/new-PID reopen,
Spreadsheet or Presentation functional acceptance, DMG install/mount/copy
identity, post-native resource closure, and release-signature acceptance.
Distinct PIDs from terminating and reopening the source fixture do not close
the saved-output lifecycle gap. No historical Mac result is inherited.

The cleanup source uses NSRunningApplication.terminate/SIGTERM and preference
restoration; `eigenAppAfgesloten=true` is retained without claiming normal
Command-Q behavior. This audit started no app, recording, browser, runner,
download, build or native probe and changed no product or main files. Other
platform and C2 functional results remain with their assigned owners.

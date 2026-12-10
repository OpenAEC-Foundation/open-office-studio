# PR #438: current macOS package-proof qualification

**Bounded result:** the new source, producer identity and retained native
open/render observations are qualified. **Strict codesign remains FAIL.** No
release, native edit/save/lifecycle or #437 performance acceptance follows from
this result.

Candidate `06463900c679f0c2780006999f639f19dbdde215`, tree
`1a641900267f261000bb933d31d55b801e47613c`, version 2026.50.1.
[Desktop run 48549927321](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48549927321),
attempt 1, Mac job **149163890854**, completed SUCCESS at 13:09:10 UTC.
The copied final API snapshot also reports overall run SUCCESS. This audit
qualifies only the selected Mac payload, not the other platforms' functional
acceptance criteria.

The immutable API snapshot links PR #438 head to this candidate and base
`9d58401a8ea582a8c2dfdbc80e4e46a966bb2d23`. The recorded workflow-event value
`GITHUB_SHA=c45a81eed51a530e5acc8cb6e2112fd191f8ac59` is kept separately.
The frozen workflow explicitly checks out the PR head, and the fresh recorder's
actual `git HEAD`/tree match **06463900 / 1a641900**. The event object's tree was
not available locally or fetched; no event-tree equality is asserted.

The coordinator supplied the existing small official artifact **16408418075**:
1,265,825 bytes, SHA-256
`6acfb9a5570badeaca414d3c7273eddfbba9d7fe8a7727f8c088b20ad2183059`.
Its complete local bytes, all 26 unique safe member names, CRCs and member hashes
were checked against the retained unpacked files. Raw API snapshots and the
original ZIP are retained here. Artifact ID/digest selection comes from the
coordinator's intake; this audit made no new API request. Artifact expiry and
creation timestamps were not in the supplied small metadata.

| Area | Current evidence |
|---|---|
| Source | Actual checkout/tree, PR API head, recorder/config hashes and named Mac build/identity/open/report steps match |
| Info.plist | 4,333 original decoded bytes; SHA `97a8ade645c9c2fc0b2d25ba96cec6f8a2b70cb13e32ff7ffaafe1914ae4f8c4`; actual app ID `org.openaec.office-studio`, version 2026.50.1 |
| Main Mach-O | Producer reports ARM64 / 80,266,304 bytes / SHA `b058841bf7cff3e9b3010a842a5b5936904577309915a21004886e42229b7bcb`; same hash/size in current inventory |
| Inventory | Seven entries, paths/modes/three file hashes; digest `876f2927186f2f99eca596c81d6349ab64e3a198d6038d8297749099a85907da`; before/after equal during the short witness interval |
| Codesign | **FAIL:** `--verify --deep --strict` exit 1, “code has no resources but signature indicates they must be present”; display exit 0 |
| Signing phenotype | `0x20002(adhoc,linker-signed)`, Team not set, Info.plist not bound, no sealed resources. This is not valid bundle-signature or Developer-ID acceptance |
| Full CDHash | Raw `CandidateCDHashFull sha256=2465a4fe5412896cb606515f4e3af96468beabd401cb4c13b54db330d9fe8d8e` retained; the collector's empty summary array is not treated as absence |
| Trust/entitlements | Notarization, stapler/Gatekeeper and entitlements not proven/retained |
| File associations | Current actual plist and report agree on 32 extensions |
| Native opening | Original XLSX startup path and later DOCX path handled through LaunchServices; producer asserts one matching app process and unchanged inputs; those first two PIDs/receiver acknowledgements are not retained |
| Cleanup | `eigenAppAfgesloten=true`; producer uses NSRunningApplication.terminate and SIGTERM, not a Command-Q/save lifecycle proof |

Four **current** original final images were independently viewed. DOCX shows
Winter morning / Silver lantern / Garden window; ODT shows Spring garden /
Open window / Morning light, with its converted unsaved DOCX-copy notice.

| Input / phase | Current PID | First retained positive window capture |
|---|---:|---:|
| DOCX open | 35327 | 6.29 s |
| DOCX reopen | 35489 | 10.08 s |
| ODT open | 36351 | 7.62 s |
| ODT reopen | 36661 | 7.61 s |

All four initial captures were unreadable. These are sampled cold-open render
observations, not a controlled performance comparison. Reopen means the original
input was reopened in another observed process; no edited/saved bytes or normal
save/quit/reopen acceptance is implied. Some intermediate window captures were
overwritten; their actual missing hashes remain explicit in the receipt.

Generic stream-verification code was reused only after checking its pinned
source. The four producer helper files remain byte-identical to their prior
versions; every result above was nevertheless verified against **this new
artifact and source**, not inherited from C1/ba7. The helper uses AX window
size/position setters, a dark-mode preference and normalized OCR. It supplies no
strict live keyboard-focus target, edit, Undo/Redo, save, full-quit or saved-file
new-process oracle. The seven-entry inventory was checked before native launch,
not again after the native cases. #437 Unicode semantics and app A/B measurements
remain with their respective owners; ASCII smoke images do not close them.

Large Office artifact **16408478013**, 75,031,421 bytes, SHA
`cb13525ab65730651f41f358f55579e025bef8f4929a311d4a0dba91201584f0`,
remains **metadata only**. No large ZIP/DMG, mounted/copied bundle or installation
was downloaded or checked by this audit. Actual Mach-O bytes are not retained
locally; its producer-reported hash is joined to the current inventory.

[mac437-audit.json](mac437-audit.json) contains the exact raw command streams,
member/source hashes, cached API hashes, observations and remaining gaps. This
docs-only audit started no app, browser, host, HID/Swift port, build or CI run,
and changed no main, tag, release or published asset. No local recording session
was started. The original source and all old failures remain unchanged.

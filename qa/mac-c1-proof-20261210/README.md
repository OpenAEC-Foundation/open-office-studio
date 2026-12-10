# C1 macOS retained-proof qualification

Source `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`, tree
`90c6b16b8f63476bc761d431478e44e867229948`, version **2026.50.1**.
Only this evidence directory changes; no product or dialog-driver edits.

The selected Mac job **149061756120** in run **48520507938**, attempt 1,
succeeded. The overall run failed on another platform; Mac job success does not
establish full functional or release acceptance.

One small official artifact was downloaded: **16393777802**, `pakketcontrole-macOS`,
1,171,025 bytes, SHA-256
`341ab63f2da47390995d0f824ad4c49502f9aa23a9f921a95ce5a4b81c096d69`.
All 26 unique ZIP members passed CRC/name/hash checks. Raw cached official API
bytes are retained unchanged under `raw/`; their source is the integration chat's
completed monitor snapshot. The artifact expires **10 March 2027**.

`audit.py` rechecks the retained ZIP and APIs offline, decodes original command
streams and Info.plist, recomputes inventory/member/source hashes and emits
`audit.json`. It starts no app or network request. Run with Python:

```text
python qa/mac-c1-proof-20261210/audit.py
```

| Area | Bounded result |
|---|---|
| Producer/source | Exact C1 checkout/tree/run/attempt, recorder/config hashes and build/open/report steps verified |
| Built app identity | ARM64; `org.openaec.office-studio`; version 2026.50.1; Info.plist bytes decode and hash-match |
| Main Mach-O | 80,266,304 bytes; SHA `85c76038da9567fcb336e0fe2461aaf68b396435a0306f3a89d33aa4682ab5dc` |
| Inventory | All seven entries, modes and three file hashes; witness before/after equal; **before native launch only** |
| Signing | **FAIL**: strict/deep verify exit 1, missing sealed resources; display exit 0, linker-signed adhoc stub `0x20002`, Team not set, Info.plist unbound |
| Release trust | Developer ID, notarization, stapler, entitlements and Gatekeeper acceptance **not proven** |
| File associations | Retained actual plist/report agree on 32 extensions |
| LaunchServices | Initial XLSX and subsequent DOCX paths handled through `open -a`, one-process/source-hash checks; actual PIDs for these first two rows not retained |
| Writer render | DOCX open/reopen and ODT open/reopen have retained readable body+ribbon final images and distinct PIDs |
| First paint | Initial captures unreadable in all four cases; no immediate-render pass |
| Actual keyboard edit/save | **NOTRUN**; no edited/saved bytes or input/focus/Undo/Redo ledger |
| Normal lifecycle | **NOTRUN** for Command-Q/save/new-PID roundtrip; producer uses NSRunningApplication.terminate and SIGTERM |
| Own cleanup | Retained `eigenAppAfgesloten=true`; no own app/host/capture started by this auditing chat |
| Large installer | Office artifact 16393582849 metadata only; no large ZIP/DMG download, mount/copy/install/post-native identity join |

Four original final PNGs were independently viewed. DOCX shows **Winter morning /
Silver lantern / Garden window**; ODT shows **Spring garden / Open window /
Morning light**, with the conversion-to-unsaved-DOCX notice. Those source fixtures
are generated during CI; the actual generated file bytes are not retained, only
their reported hashes, the frozen generator source and images. Some intermediate
window images were overwritten and are explicitly listed as unretained hashes.

| Format/phase | PID | Producer time to readable window capture |
|---|---:|---:|
| DOCX open | 41508 | 10.21 s |
| DOCX reopen | 41563 | 12.86 s |
| ODT open | 42161 | 14.85 s |
| ODT reopen | 42901 | 12.16 s |

The existing producer helper resizes/repositions its own window through AX,
sets its own dark-mode preference and uses casefold/whitespace OCR matching. It
does not provide the strict native input-target or keyboard-save acceptance
used by earlier dedicated investigations. Reopen here means reopening the
original unchanged input, not a document edited and saved by the user route.
No Presentation or Spreadsheet editing/save acceptance is borrowed.

The separate headless-dialog CJS-driver failure and its QA-only correction remain
separate. No retry, new build/host, release acceptance, main change, tag or
publication is authorized or performed by this evidence qualification.

# Q4 Paste Special — independent retained-evidence audit

**PASS for all six bounded browser scopes**: values, formulas, formats and
All+Transpose, including the specified Undo/Redo states, Save as/direct download
and fresh-context reimport. This is **browser internal-copy fallback** under
abort-only clipboard transport. It is not native-app or system-clipboard
acceptance, full #20 acceptance, or a PASS for the complete multi-suite CI job.

This audit only reads existing root-provided evidence. No GET, GUI/browser
execution, build, host, CI dispatch, correction, issue change, PR, main merge,
tag or publication was performed. Original Q3 failures and other Q4 suite/job
statuses remain unchanged. No follow-up run is needed for these six scopes.

## Exact source

- Application C1: `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`, tree
  `90c6b16b8f63476bc761d431478e44e867229948`, version 2026.50.1.
- Executed QA: `f311b7e5daefca656895304732749cd45d55a25e`, tree
  `43b6d2be41bd4fdbc24b763ff31613925e9a6be8`.
- Oracle, source fixture and source-pin inventory equal the reviewed save-contract
  fix `91a762c0` byte for byte in Git. Neither expectations nor product source
  were modified for this audit.

Each report/request/build receipt/supervisor agrees on the exact application
source/tree and route; parent provenance also binds the QA source/tree. The
request SHA and build-receipt SHA match the original bytes. Builder and dependency
lock hashes were independently compared with C1 Git blobs: Linux/macOS match
their LF bytes; Windows matches the **exact LF→CRLF transformation**, not an
arbitrary alternate hash. The shared verifier recorded a clean source checkout
and full output inventory before/after execution. The frontend assets themselves
are not retained in these proof archives, so this audit does not independently
rehash the 717 normal-route / 625 hosted-route frontend files.

## Linux

| Browser route | Independent scoped result | Supervised duration |
| --- | --- | ---: |
| `/` | PASS | 32.643 s |
| `/office/` | PASS | 31.977 s |

Actual browser platform `Linux x86_64`, Control modifiers, Chromium 151.0.7922.34.
Root-provided artifact `16399965249`, 1131198 bytes; original whole ZIP SHA256:
`053481af8bcec5ee29a54679fa0868eb4945531c58a82d528fbeb3e84a07568e`.

## macOS

| Browser route | Independent scoped result | Supervised duration |
| --- | --- | ---: |
| `/` | PASS | 47.242 s |
| `/office/` | PASS | 40.477 s |

Actual browser platform `MacIntel`, Meta modifiers, Chromium 151.0.7922.34.
Root-provided artifact `16399815845`, 845568 bytes; original whole ZIP SHA256:
`7dc88e4fbb30d3e9bf5982a0553dd6d0676d2a03f977a45eddebf5d4dc3b95fe`.

## Windows

| Browser route | Independent scoped result | Supervised duration |
| --- | --- | ---: |
| `/` | PASS | 33.813 s |
| `/office/` | PASS | 35.817 s |

Actual browser platform `Win32`, Control modifiers, Chromium 151.0.7922.34.
Root-provided artifact `16399706289`, 1206602 bytes; original whole ZIP SHA256:
`a2197dda348bb52ceb6618cab82cd6fa2c548e8627187b7bc3aa81ba9afafcce`.

## What was independently checked

All three existing whole ZIPs match their supplied sizes/digests, have valid CRCs
and no duplicate members. Artifact-ID assignment comes from the integrator's
metadata; no new API request was made. Original ZIP locations are recorded in
`qualification.json`.

Across the six scopes, **114 actual downloaded XLSX checkpoints** independently
pass the unchanged standard ZIP/XML oracle. Reported hashes, complete populated
cell snapshots and cell counts match actual bytes. This includes all modes'
initial save, history and fresh-reimport saves; the preflight adds its N1 marker.
All 60 separate history-copy files also equal the corresponding raw checkpoint.
Source fixtures remain byte-identical. All+Transpose's two-step history is
explicitly checked, including the formats-only intermediate state; it is not
silently treated as one atomic Undo.

All 60 recorded fresh contexts are closed: preflight open/reimport plus each
mode's edit/reimport pair. Context names/order and reimport output filenames
match the executed source. Guard integrity and the exact abort-only transport
call sets are retained. The actual field/pointer gates and visible formula-bar
checks are source-enforced; complete DOM snapshots of every stage are not saved.

Every recorded pointerdown/keydown/keyup is trusted, as are the tagged formula
input events. Each scope records the correct modifier on 19 Save, 5 Undo,
5 Redo, 4 Copy and 4 Paste Special key releases; Undo/Redo also retain all five
key presses each. Window-level handlers intercept some shortcut keydowns before
the document-level diagnostic observer, so this is not a complete keydown trace.
Each scope also retains **29 untrusted auxiliary click and 10 auxiliary input
events**; these are not relabelled as trusted physical input. The source uses
ordinary file-chooser import and download anchors; the audit does not invent an
exact target identity for every untagged auxiliary event.

All per-scope HTTP/WebSocket egress ledgers are empty. No system clipboard success
is inferred: actual copy captured the app's internal source and denied OS writes;
Paste Special used the production internal fallback. Original and copied values,
formula references/caches and selected resolved formatting properties are checked
in XML. **No paste-scope PNGs are present**, so there is no pixel/font/layout
fidelity claim.

## Clock and cleanup

For every scope, the build receipt precedes child start; report completion falls
inside the original supervised lifetime. Child completion is before all original
suite deadlines, the request's absolute stop and the user's hard stop. There is
no clock reset or timeout extension. Every supervisor records owned-root exit 0,
no signal, no timeout and observed exit; all reports record resourcesClosed true
and no cleanup error. These are browser/suite resource receipts, not native
application quit/exit-zero evidence. This offline audit opened no local app,
browser, recording session or helper resource.

## Durable evidence

`raw/{linux,macos,windows}-paste-evidence.zip` are compact **derived subsets** of
the original proof archives, preserving all own-suite report/XLSX bytes plus
the common parent provenance, requests, supervisors and build receipts. They
are not renamed official artifacts. `raw/manifest.json` binds each derived ZIP
and each unchanged member SHA/size to its original whole-archive digest. Total
derived ZIP size is 674250 bytes. `qualification.json` contains the six scoped
results and every independently audited checkpoint hash.

Historical authorized request files inside those evidence ZIPs are consumed
receipts, **not new execution authority**. No workflow or runtime request was
activated. These results may be reused on this exact C1/QA pairing without
rerunning valid cases; remaining #20/cross-app/native acceptance stays separate.

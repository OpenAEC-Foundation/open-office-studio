# Q5 dialog keyboard evidence — bounded acceptance

The retained evidence supports **36 scoped case passes**: six cases on each of
Windows, Linux and macOS hosts, for both `/` and `/office/`. This is headless
Chromium browser coverage, not native desktop accessibility or full #24 acceptance.

App source: `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`, tree
`90c6b16b8f63476bc761d431478e44e867229948` (C1, 2026.50.1).
QA source: `c03d4c008304906f4724fe1d7f3db09f8d2b2b78`.
[Coordinator Q5 run](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48538802942).
No equivalence to the separately merged current-main #434 subset is inferred.

| Host | `/` cases | `/office/` cases | Runner cleanup | Retained artifact |
|---|---:|---:|---|---:|
| Windows | 6/6 PASS | 6/6 PASS | Own browser/server closed | 16402902612 |
| Linux | 6/6 PASS | 6/6 PASS | Own browser/server closed | 16402237703 |
| macOS | 6/6 PASS | 6/6 PASS | Own browser/server closed | 16401862952 |

Each route covers Writer, Spreadsheet and Presentation **Save-as cancellation**
and **Keyboard shortcuts Help**. All six original cases are present in order;
none is skipped. Independent reconstruction of the actual ledgers confirms one
complete forward and reverse ring, stable raw controls/native radio selection,
focus inside, `:focus-visible` and unchanged synthetic field draft. Across the six
route runs, the passive observer retains **264 trusted modal Tab/Shift-Tab
keydown events**, **72 trusted Escape keydowns**, and **4,442 passive events**.
No Tab is observed outside a modal in these runs.

All 18 module timelines retain the original clean filename/tab baseline without
a dirty transition, including intervening state-change observations. Public
Save-as readiness is reached inside the original shared readiness budget. The
actual product-restored opener is Writer's textarea, Spreadsheet's panel span,
or Presentation's panel div. Escape snapshots return to the corresponding
opener descriptors, with no remaining modal. The frozen runner also asserts exact
connected DOM-handle identity and canceled-field reset on dialog reopening,
twice per case; those assertions passed. No saved-document or process reopen is
implied by **dialog** reopen.

There is a specific observer limit: the document-level key listener retains no
F12/F1 opening keydown rows. The frozen product handles/stops those events in
Window capture, before this observer. Before/after key milestones show modal
count 0→1, the actual dialog/field assertions pass, and each case includes two
openings and cancellations. This supports source-qualified opening behavior,
not an independent raw opening-key target or receiver acknowledgement.

The audit joins all six exact request hashes to runner reports and build receipts,
both source/tree identities, all fixture hashes, and each parsed frontend inventory
digest. Normal builds list 717 files; hosted builds list 625, with relative `./`
build base and the actually requested `/office/` URL. Windows lock/builder hashes
match their exact CRLF checkout bytes; Linux/macOS match canonical Git bytes.
Full frontend output bytes are not retained in these proof archives: the audit
does not recreate that check. Before/after `verifyBuildReceipt` success is
qualified through the frozen runner, matching inventories and PASS completion.

The coordinator's whole-archive CRC results are reused. The three whole ZIP
hashes were recomputed locally, and 96 selected member bytes were hash-joined
to the retained reports, requests, receipts and 72 original 1440×1000 PNGs.
Six representative unfinished PNGs were independently viewed, covering both
dialog families and all modules/hosts/routes. This is not a contrast review of
every individual focused control. Exact original member hashes and all bounded
results are in [q5-audit.json](q5-audit.json).

| Whole proof | Bytes | SHA-256 |
|---|---:|---|
| Windows | 5,175,142 | `4d07b655410bacaff754e5d746e5c62a095d832717867a828fa911e0416496a4` |
| Linux | 4,862,098 | `e0f040e5a3562ff7761fdf511f1b419b27c27d50c103bfaefefabd00a821b999` |
| macOS | 5,267,171 | `7e65b639ab58b7f98059e4cb5affb176f3911a11b6ce2f752c344ed5b7112112` |

No native keyboard handling, screen reader, nested/modeless dialog, full contrast,
document edit/save/normal-quit/new-PID, general renderer or complete resource
acceptance is claimed. No HTTP abort or WebSocket attempt was retained; this does
not establish a general zero-egress guarantee. The separate Presentation
functional failure is outside this review and remains separate. Historical Q3/Q4
failures stay unchanged; Q5 does not retroactively prove their exact causes.

This documentation audit uses existing local bytes only. No GET, build, browser,
native host, CI run, product patch, issue update, main write, tag or publication
was performed by the auditing chat. No own recording/CUA session was started.

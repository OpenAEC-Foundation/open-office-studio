# #401 C2 production-browser acceptance — PASS

Application: fe4796f778524115e3769fcb88059b0588684d52 /
tree51d9867740b7cafc461dd9729d336f4c52001d9b /2026.48.2.
Executed QA:06ae040fb6e788b915da936900c2394c21675782.
One root-controlled local Windows headless Chromium151.0.7922.34 execution,
2026-11-30 12:46:46–12:47:16UTC, normal supervisor exit0, no timeout.

All four real Go To routes passed on the production `/office/` Suite output:
body single-click/Escape, body double-click, body numeric selection, and table
cell double-click. The marker lands at visible offset5, never the old offset4.
Each route tested actual typing, Undo/Redo, browser Save as/download, another
direct save, closing the context, reopening the saved DOCX in a new isolated
context and navigating/editing/saving again. No editor or engine setter.

The independent Python standard-library audit checks all12 original DOCX
downloads (Undo, saved, reopened for each route), every exact start/end/name/ID/
story/range for all5 bookmarks, body/cell text, absence of tab/br/other inline
controls, original1table/3rows/9cells/10paragraphs and bold control. Saved X and
reopened RX are at the correct target in each route. Four original PNGs were
visually reviewed: correct body/cell markers, preserved surrounding text/table
and bold. Font-substitution informational toasts are visible; this is not a
font-layout acceptance. No new bookmark defect was found.

## Actual producer/output binding

Original joint producer [46416788828/a1](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46416788828/attempts/1),
job141841428600/admin0902f087. Complete outputartifact15378030808,
115046597bytes/SHA256f58d73f6ee009a946d4f21c57bbcde888ad2a5ce879af6b0e68b420fe2507989.
Root downloaded once; this consumer reused those exact bytes. Runtime checked
official run/job/output/proof artifact metadata, full ZIP/member hashes and
all792 staged outputfiles before and after the cases. This was no Vite dev
server, source import, rebuild, native installer or C3 acceptance.

The original overall joint **FAIL** is preserved: the later unrelated #27 PPTX
notes Undo consumer failed. Only these actual build bytes were separately
qualified using the immutable original stage/proof receipts and root's full
794-member CRC/hash audit. The original print XML audit pending flag remains
pending in that proof; this #401 result does not turn other consumers green.
Original request, root code review, exact build-output qualification, raw
receipt/envelope, actual report/supervisor/stdout/stderr are retained here.
Root's pre-run review correctly says newBrowserResult=NOT_RUN; the actual later
report and independent audit provide the new result without rewriting it.

BrowserServer and private HTTP server closed normally; own child exit was
observed. No external HTTP/WebSocket attempt or page error. No desktop CUA or
recording session started. No user apps, shared processes, main/tag/release or
public release assets were changed.

## Scope and reproduction of the offline audit

`python -B audit.py THIS_EVIDENCE_DIRECTORY` reads retained artifacts only;
it never starts an application. Independent audit:12files/4routes PASS.
This is supported browser download/save and new-context reimport, not native
filesystem save or a new browser process. Windows C2 native d073a385 remains
separate valid evidence; no new Linux/macOS native acceptance is claimed.
No broad Writer or whole-candidate acceptance, issue close or new issue.

# Initial macOS rich-control audit (read-only)

Integration subsequently reported the same early rich-control failure on
Windows and Linux. This originally audited file remains macOS evidence, not a
macOS-specific product classification. Reported Windows control SHA256:
bb851d89201c69ae950615ac56128405fdf4179991202e549af66eda075e4056;
Linux:8623cb2b143b4d35a90fcb33e9c4f71efbb117a546bf283b4d83263f3d816283.
Those additional files were not re-downloaded or independently audited here.

The original macOS production-browser run on application d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c stopped before the #433 fast pair. Its FAIL is retained, not replaced by this audit.

Root's verified artifact is 16393685248, 3271784 bytes, SHA256 4c49bb5a87c91fafa8da912dc1b4260a4f7054c63f58feb69f751e310721525a. Existing extracted files were read locally; this author made no GET, browser, clipboard or GUI request. Root's whole-ZIP verification is reused, not independently claimed here.

`macos-initial.json` binds the actual DOCX, original case report and PNG. The DOCX has exact text `CONTROL: BOLD ITALIC tail`, no bold, and italic at zero-based indices 0, 8, 13 and 20. Its runs have no style references, and Normal/docDefaults contain no bold/italic inheritance. The failure image also shows the plain-looking contribution. This is not a direct-style-oracle false negative.

Read-only execution of the actual application's `leesHtml` and `koppelOpmaak` with the original clipboard HTML and the **whole** saved paragraph reproduces all 24 character styles exactly. Mapping only the intended pasted substring gives the expected bold9–12 and italic14–19. The production paste handler captures `huidigBereik` before its deferred `naPlakken` flushes pending input. A captured start0 including the typed prefix is therefore a concrete candidate explanation. Actual session selection was not recorded, so this is not yet a definitive causal reproduction.

The complete failed case lasted 3404ms. It has no per-paste/save timestamps and no inputEvents array because that snapshot occurs only after the later fast pair. Thus these files cannot separate a stale session selection from other range/timing routes. They do establish misplaced formatting, rather than only a too-early export. No new issue, product fix, criterion relaxation or retry is warranted from this audit alone.

Possible minimal next QA observation: retain the already-passive trusted key/paste MIME/focus/timestamp log on an early control failure too, and record readiness around typing the prefix. Preserve the first untouched DOCX and the exact existing control assertion. Any new host allocation and that QA-only code change require integration's review; no such execution was started here. Product068b and applicationd4ae remain unchanged.

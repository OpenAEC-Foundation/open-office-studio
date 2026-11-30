# Disabled C2 Writer footnote insertion acceptance

One exclusive QA group assigned by integration9635: new footnote insertion via
References > Insert Footnote, subsequent ordinary body edit Undo/Redo, browser
downloads, fresh-context reimport and another body edit. No endnotes, settings,
conversion, print/PDF, hyperlinks, product fix or broad Writer acceptance.

Application fe4796f778524115e3769fcb88059b0588684d52 /
tree51d9867740b7cafc461dd9729d336f4c52001d9b /2026.48.2.
Reuse only the already qualified original output15378030808 of
run46416788828/a1/job141841428600. Its overall joint FAIL is preserved. The
immutable original proof and root's separately qualified build-output receipt
must pass all existing source/API/archive/member/inventory/envelope gates.
There is no second build/download or acceptance of C3/another source.

## Historical coverage and actual UI contract

- `docs/tests/2026-11-06-documentmatrix.md` D3 covers preservation of an existing
  note. It does not establish new insertion on C2.
- `docs/tests/2026-11-09-writer-44-45-51.md` and its old script cover real
  shortcut insertion on an older production build; that script also inspects
  editor API state. It is not current C2 UI acceptance without a bridge.
- `docs/tests/2026-11-10-writer-nootvervolg.md` and closed #282 cover historical
  new footnotes and continuation/history on candidate1e5afa39. This is reused
  as history, not misrepresented as an entirely untested feature.
- Live open+closed issue title/body intake: #51 feature family, #144 configured
  number-format mismatch, #282 continuation reference-style leak, #284 delayed
  reload selection and #302 stale header/footer notices. Their old evidence is
  distinct; no new issue or reopening is warranted before a concrete failure.
  Searches: `footnote in:title`, `note in:title label:tekst`,
  `footnote undo in:title,body label:tekst`, all states. Issue bodies were read.
- C2 `usePagina.noot()` uses package mutation and explicit Reload Document
  confirmation. The UI warns that earlier changes cannot be reverted with Undo.
  This test retains that warning and tests Undo/Redo of a subsequent ordinary
  body edit, not Undo of the deliberately reloaded insertion. No acceptance
  criterion is silently weakened into an expected failure.

## Fixture, actions and independent expectations

The fixture is read at runtime from the verified output's `templates/nieuw.docx`,
36568bytes/SHA256d9086d4aa437d814620135a6dffb06ff940a9dbf5c34a6589d537d9112c41f74.
It has one empty body paragraph and no note parts. It is not replaced by a
custom document or source-engine mutation. Actual keyboard types FN_BODY_C2.

1. Exact input focus, real typing, save/download, close context, import saved
   bytes in a new context and save again: short actual focus/save/reopen preflight.
2. Real Ctrl+End, References > Insert Footnote; dialog text FN_NOTE_C2; Insert;
   preserve original Reload Document warning; Continue and wait for completion.
3. Download inserted note. Expect body FN_BODY_C2 with one semantic reference
   ID1 at text offset10; unique relationship/content-type join to footnotes.xml;
   positive note ID1 with text ` FN_NOTE_C2`, one footnoteRef, FootnoteText
   paragraph and exact FootnoteReference/superscript on both marker runs.
4. Ctrl+Home/type X, Undo/download baseline with note, Redo/download XFN_BODY_C2.
   Note ID/text/reference/style remain exact; ordinary body text acquires no
   reference style or superscript.
5. Close context, import actual Redo DOCX, Ctrl+Home/type R, download
   RXFN_BODY_C2 and preserve the same note join/style. No new browser-process or
   native-filesystem claim. Six DOCX downloads total, plus bounded screenshots.

Oracle negatives reject wrong/duplicate ID, missing reference style/superscript,
wrong relationship, changed note text, extra tab/field, same-text moved reference
and leaked style. The synthetic positive only validates the checker; it is not
a product result. Source/read-only Node checks17 PASS; two additional Vitest
checks use the actual C2 `voegNootIn` package helper (noten.ts and ooxml.ts
Git-source qualified), accepting its real output and rejecting the formerly
confused package-namespace Type URI. Relationship XML namespace is
`.../package/2006/relationships`; footnote Type is separately
`.../officeDocument/2006/relationships/footnotes` from C2 WREL.footnotes.
Original801 QA-oracle rejection is retained verbatim in review-801-blocked.json;
it never ran an app. Both body and internal marker runs must contain no ordinary
text; two same-text merged-run negatives reject the second review counterexample.
Initial actual allocation1796045222407 stopped on a driver selector timeout
before typing: the production input is portalled to document.body and cannot
have the requested tab-pane ancestor. Its original FAIL/exit1 and complete
input/package PASS receipts remain in docs/tests/writer-footnote-c2-20261130/attempt-1.
Zero downloads/no footnote action; no screenshot was captured before open()
returned. The pinned production asset proves the portal boundary independently.
The small proposed driver correction uses the already-proven C2 canvas
click/Ctrl+Home and records passive active-body-input focus
witnesses rejecting other stories/dialog/read-only/non-editor inputs. An early
open failure now retains its own page/context before focus and attempts one
bounded screenshot without new input. No locator.focus or DOM/model setter.
Source/read-only Node checks22 PASS, plus the two existing actual-helper checks.
Footnote functionality remains NOT_RUN pending new independent review/allocation;
this is no automatic retry or product issue.

## Execution boundaries

Pending template stays executionApproved=false/reviewApproved=false, actual
paths/nonce/clock/manifest/output binding null. Root review and one new explicit
headless allocation required. A fresh request binds all15 actual runtime files
to Git/file hashes. Shared origin/bundle verifier and complete archive checker
are reused unchanged from reviewed06ae; superviseOwnCommand is the same reviewed
own-child deadline controller. One absolute10minute clock includes30s cleanup.
Only own Chromium/context/loopback server; service workers blocked and external
HTTP/WebSocket attempts fail. No user GUI, Computer Use or recording. First real
failure stops with untouched artifacts; no automatic retry or issue on suspicion.

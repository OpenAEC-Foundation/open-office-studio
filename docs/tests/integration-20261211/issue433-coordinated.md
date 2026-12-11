## Problem and scope

In Writer, Paste as Plain Text leaves a short-lived intent behind. An ordinary Ctrl+V shortly afterwards is also treated as plain text, losing the formatting that ordinary paste should preserve. This is one paste-intent lifetime bug, separate from the broader clipboard feature matrix in #20.

## Environment and independent evidence

- 10 December 2026, Windows development Suite 2026.50.1, application `ba7df995831e25f3cce9d7881062e13718dbddc3`, tree `a7c901fc4462c70667e40012f157b606eccea3c0`.
- Desktop producer 48366380668/a1, head `7fa6bc1b634994b7d73bc1e05f9b7ce86f2d6c9d`, exact same tree.
- Native installed EXE SHA256 `4f942aed5ebd90d78bd3711b59739eb53a484e0079b219cc9e4b45402363300e`.
- Both the actual production event callback and real Windows input followed by saved DOCX independently reproduced the problem. No separate unverified user screenshot is being treated as reproduction.

## Reproduction

1. Copy the synthetic Writer phrase `RICHCLIP10 bold italic plain` containing bold and italic runs.
2. Paste normally into a blank paragraph as a control: source bold and italic are retained.
3. In a new blank paragraph press Ctrl+Shift+V, then ordinary Ctrl+V promptly. The independently recorded native chord gap was 314 ms.
4. Save the DOCX, close normally and reopen in a new process. Inspect actual runs as well as visible text.

Actual: both contributions in step 3 are plain. The next ordinary paste should regain normal rich-paste behavior. The control in step 2 proves the source clipboard contained formatting.

## Source boundary

On the frozen source, `src/tekst/bewerken/TekstBewerken.tsx` sets `plakAlsTekst.current` on Ctrl+Shift+V and checks only whether its age is below 1500 ms. Ordinary Ctrl+V and consuming a paste do not clear that intent. An AST-qualified execution of the real callback gives `[true,true]` for plain then ordinary paste 200 ms apart, versus expected `[true,false]`; the 1601 ms control passes. Blame places this behavior in 5c80ccaa (28 October), not PR424/425.

## Acceptance criteria

- Plain-paste intent applies to exactly its intended paste. The following ordinary paste preserves source rich formatting, including the fast consecutive sequence.
- Preserve plain paste, ordinary HTML/RTF/plain paste, normalized rich-only clipboard redispatch, active Writer ownership and unrelated input fields.
- Cover consuming/resetting intent, normal Ctrl+V after Ctrl+Shift+V, expired intent, wrong target/hidden tab and rich-only redispatch with actual production callbacks.
- Verify a production-browser path and a current Windows saved-DOCX control on one fixed candidate; record Linux/macOS/native gaps explicitly. Do not equate mocked clipboard or a green build with native acceptance.
- Preserve original failing callback report and native DOCX evidence.

## Evidence and coordination

[Source review and intentional failing regression](https://github.com/OpenAEC-Foundation/open-office-studio/tree/0a6ca5894e9437b990c46f4c2478ee34476153ae/qa/clipboard-review-20261210).
[Native saved DOCX, timing, XML audit and final reopen](https://github.com/OpenAEC-Foundation/open-office-studio/tree/0a6ca5894e9437b990c46f4c2478ee34476153ae/docs/tests/integration-review-20261210/windows-observations).

Open and closed duplicate titles/descriptions were checked: #20 is the existing umbrella; #196 concerns comment-reply routing, #209 header parity, and neither is this intent lifetime. Exact CtrlShiftV/plain-paste searches found no scoped duplicate.

Integration coordinates this fix; the existing Writer tester chat is the sole implementation owner on `codex/fix-writer-plain-paste-20261210`. Other computers should not start a competing fix. Related #20 remains open. This task permits no main merge or publication; the other computer remains release owner. Today's execution stops before 15:45 CET.


## Integration coordination — 11 December 2026

This issue was accidentally auto-closed by the negated closing phrase in PR438. That PR only merged the UTF-16 performance improvement; this clipboard behavior was not accepted or fixed there. The PR wording has been corrected and this issue is reopened. The original evidence and acceptance criteria remain unchanged.

The original one-shot implementation068b8595 remains frozen and unmerged. Its existing author validates compatibility and the production test consumer against fresh main6b3affdc without concurrently editing the shared product file while the #435 owner investigates the range defect.

Today: reviewed/tested fixes may enter main by normal PR under explicit user authority. The integration chat is the sole main/CI operator. Other PC remains release owner; no release/publication here. Wind-down15:00CET, evidence/cleanup15:10, hard stop15:20CET; no automatic continuation.

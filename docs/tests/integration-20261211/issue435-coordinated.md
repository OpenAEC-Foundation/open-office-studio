## Problem and bounded scope

Ordinary rich paste immediately after typing a plain prefix can apply the clipboard formatting to the wrong character ranges. The saved text is correct, but bold/italic lands partly in the prefix instead of only on the pasted words. This occurs before any Paste as Text operation and is independent of the one-shot plain-paste intent covered by #433. Related feature tracking: #20.

## Independently observed environment and evidence

Synthetic blank Writer DOCX, production frontend at exact application `d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c`, tree `90c6b16b8f63476bc761d431478e44e867229948`, development version 2026.50.1. Private Chromium hosts on Windows, Linux and macOS, original [run 48520513608](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/48520513608), attempt 1. This is not a public release identity.

The original real Clipboard API readback contains plain `BOLD ITALIC tail` and HTML `<p><b>BOLD</b> <i>ITALIC</i> tail</p>`. Actual keyboard paste and downloaded DOCX were used; no editor setter or clipboard-success shim was used. [Original archives, per-host DOCX/PNG and independent XML audit](https://github.com/OpenAEC-Foundation/open-office-studio/tree/b7d92331234b3a322ac68fa03115b11ed5e478bc/docs/tests/fix-round-20261210/initial-browser) are retained unchanged.

## Reproduction

1. Open the empty `public/templates/nieuw.docx` in the built Writer browser app and qualify actual editable body focus.
2. Put the above HTML/plain pair on the real clipboard and verify its MIME readback.
3. Type `CONTROL: ` and follow immediately with ordinary Ctrl+V on Windows/Linux, or Command+V on macOS, without an intervening Save or Paste as Text.
4. Save the first result and inspect character text/direct formatting independently.

## Actual and expected

All three original files contain exactly `CONTROL: BOLD ITALIC tail` (25 characters). Expected zero-based bold positions are 9–12 and italic positions 14–19; the prefix and other characters remain plain.

Observed original direct formatting:

| Host | Bold positions | Italic positions |
|---|---|---|
| Windows | 1 | 3, 6, 8, 13, 14, 19, 20 |
| Linux | none | 0, 8, 13, 20 |
| macOS | none | 0, 8, 13, 20 |

There are no run-style references or inherited Normal/docDefaults bold/italic explaining these results. The macOS image also shows the incorrect visible contribution. The original #433 fast pair was never reached.

## Diagnosis limits

Executing the pinned formatting mapper with the entire prefix-plus-paste text from offset zero reproduces the macOS style map exactly; mapping only the pasted substring produces the expected result. The application captures its current range before a later pending-input flush. This is a concrete range/timing candidate, not an established cause: the original failure did not retain the actual editor selection or per-stage paste times. The Windows map differs and must not be assigned the same internal route without evidence. It is not established whether this is a regression introduced by either current fix.

A separate QA successor saves and verifies the prefix first to qualify #433's committed-position precondition; that is not a product fix or a passing reproduction of this immediate-typing case. No delay, repeat-until-success or mandatory user Save is an acceptable correction to the behavior described here.

## Acceptance criteria

- Immediate ordinary HTML paste after a newly typed plain prefix preserves the prefix and applies formatting exactly to the pasted words, using actual current insertion/range state.
- Preserve correct behavior at a previously committed insertion point, with no prefix and with plain paste; retain #433's separate one-shot intent contract.
- Keep exact text and formatting through Undo/Redo and actual DOCX save/reopen, with an independent XML check and visible UI check.
- Record the real selection/range and input-stage evidence needed to establish the cause. Report browser and Windows/Linux/macOS results at one fixed code point; list unavailable native/MIME checks explicitly.

## Duplicate check and ownership

Open and closed rich-paste, Writer-paste and prefix-formatting searches were read, including #126 (external text rejected), #199 (heading-to-Normal typing), #196/#209 (comment/header clipboard), #313 (tracked-review Undo) and #401 (bookmark/table offsets). None describes this immediate ordinary HTML paste range. #20 remains the existing parent overview. Integration owns this bounded intake; no additional author, priority, assignee, product patch or competing investigation is allocated here.


## Integration coordination — 11 December 2026

This issue was accidentally auto-closed by the negated closing phrase in PR438. That PR only merged the UTF-16 performance improvement; this clipboard behavior was not accepted or fixed there. The PR wording has been corrected and this issue is reopened. The original evidence and acceptance criteria remain unchanged.

Current implementation owner: the existing Writer performance/advice chat, coordinated by the integration chat, investigating the actual paste selection/range on fresh main6b3affdc. It is the sole product-file editor for the shared Writer paste area. The #433 owner validates the already frozen one-shot patch and test consumer separately; no concurrent product editing.

Today: reviewed/tested fixes may enter main by normal PR under explicit user authority. The integration chat is the sole main/CI operator. Other PC remains release owner; no release/publication here. Wind-down15:00CET, evidence/cleanup15:10, hard stop15:20CET; no automatic continuation.

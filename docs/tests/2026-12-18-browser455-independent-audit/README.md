# PR455 standard browser proof — independent offline audit

**PASS for the bounded standard browser cases**, on exact APP `d6a62af3178713b9f14b39aa796d7ba6758e222d`, tree `d91e43dff35b04a0759bb191b3f0677f30c88a24`, run `50276894523` attempt 1. This is an evidence-only branch from that immutable source. Fresh `origin/main` remained `75cf4eaf` at the start; no silent retarget occurred.

The root's three original ZIPs were reused without another download:

| Platform | Artifact | Whole ZIP bytes | SHA256 |
| --- | ---: | ---: | --- |
| Windows | 17218611745 | 3007912 | `1146c18f50894a5512568b2ba01f8379b06f6f4f0ba5fad6c670048c13edd3e5` |
| Linux | 17217469239 | 3441364 | `20788a4551afd6326eab14765d1699438c7d4278918ce20c4d58b83b4ad2d809` |
| macOS | 17216294961 | 3135819 | `8dafbcff41e8608c8812f29f239aa3b95052dd55c46f4d0258357886d2e6cdc4` |

Whole sizes/digests, every CRC, unique/safe member path, all 553 member hashes and each extracted byte were independently checked against the retained official artifact/run/job metadata and member inventories. All three jobs belong to the exact source/run/attempt and completed successfully. Artifact and fresh-build timestamps are inside their respective successful jobs.

Both `/` and `/office/` on all three platforms contain the ten exact source-declared tab/refusal/history cases, giving 60 cases. All 24 Writer issue356/361/362/363 subreport hashes join the appropriate route summary and source/build receipt. Checkout hash validation accepts only exact Git-LF or uniform CRLF. Reports themselves are never silently normalized. Receipt schema, output/base, source/tree, lock and builder hashes, inventory shape and creation time were checked; served asset bodies are not archived, so this is not a new complete frontend-asset rehash.

Six actual saved EPUB-derived DOCX files independently retain the expected edit/chapter text and order, an actual 2×2 table (`Materiaal/Aantal`, `Hout/42`), and the source fixture's image through a real document drawing relationship targeting the matching media bytes. Original EPUB hashes match the frozen fixture. Their reports record no external requests, no native bridge and successful cleanup. Other cleanup receipts were checked where present; the tab script's awaited final close is source-qualified together with successful whole-job completion. No universal OS descendant/capture-closure claim follows.

Three original `writer-combination-normal-356/reopened.png` images (one per OS) were directly viewed, without changing them. The edit marker, both chapter headings, list, image and table are readable in these bounded views. `original-png-review.json` binds those originals to ZIP member hashes. Hosted and other-case screenshots were not independently reviewed here. No cross-OS pixel/font identity or full-document typography claim is made.

The standard #400 case executes refusal of synthetic 28-level nested controls, absence of the refused tab, then ordinary edit/save/reupload/text readback. Its transient saved DOCX is not retained, so this audit does not add independent saved400XML or native recovery evidence. The harness uses existing private Office probes/SDK reads and some focus/selection helpers; it is not strict setter-free or physical HID acceptance.

This browser result supplies **no native/live-account acceptance for #91/#103**, no production relay acceptance for #394, no screen-reader acceptance for #24, and no whole-app performance result for #74. Linux Frappe/room/calendar steps and the supplemental media/poster/search-limit/PDF tests remain successful workflow/report claims with the limits in `review.json`; no new media/PDF/full-layout oracle is claimed. Product source review `966f31a0` is separate and was not relabelled as this audit.

The audit method reuses the previous PR454 reader, but all actual PR455 archives and metadata were re-audited. The listed workflow/build/test harness sources are byte-identical across the two app sources; prior functional PASS was not borrowed. No broad tests, browser/server/SDK/app/CI/build, network artifact request, GUI or product edit were started by this reviewer.

The root retains the original archives and payloads centrally at `.local/integration-20261218/browser455/` in the original Desktop workspace. Raw official metadata is copied here with text conversion disabled; full member and source bindings are in `member-inventory.json` and `review.json`. Reproduce from the repository root with that existing cache:

```sh
python3 docs/tests/2026-12-18-browser455-independent-audit/verify-retained-proof.py
```

# C2 #380 optimized browser and separate print-component audit

Scoped result: **PASS** for #380 optimized Suite `/office/` using the fixed modern XLSX fixture, actual edit/Undo/Redo/download/fresh-context reopen, independent saved XML and separately bundled production canvas component. The **joint job is FAIL in the #27 consumer**. This audit does not change that result or qualify #27.

- Application C2: `fe4796f778524115e3769fcb88059b0588684d52`, tree `51d9867740b7cafc461dd9729d336f4c52001d9b`.
- Frozen #380 QA: `89e605584eb9016c8bab2c43f4d99854affb9273`, tree `d69c36016f141f2250b467d7958ecfff16e22711`.
- Admin: `0902f08758357f532cf4f7aa164b2f167e84cfca`, tree `3a8ade9b5f579c17b69cbf493c3fe947c3cdfe18`.
- [Run46416788828, attempt1, job141841428600](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46416788828/job/141841428600): failure. Frontend, print-build and browser-print each exit0, ownedTreeClosed=true.
- Original proof artifact15378135705:1254310B, SHA256 `33831fe25bd4ca0638eef8cea41bb1572aa436f4673b0843c8df531ef78afa8f`; official expiry2027-02-28T12:15:03Z. Official digest/source/job were checked using read-only API metadata, retained in official-api.json.

`audit.json` is the reproducible read-only result. Every one of the333 original ZIP members and its extracted copy matched the existing inventory. Source/QA helper hashes, allocation/request, immutable clock, actual source/tree/producer/admin and output receipts matched. The original job used one Suite frontend build and one small print bundle; this audit launched no build, browser, server, CI job or artifact download.

All three actual downloaded XLSX files preserve the original21-part package membership, byte-identical styles, drawing/anchor/group/control/media/comment parts. The independent XML oracle checks C13, H1 marker, I1 formula40+2/cache42, empty remaining sheets and exact output hashes. Preflight has20/21 parts unchanged; edited and reopened have16/21 unchanged. The changed ordinary workbook/relationship/cell parts are listed explicitly in audit.json.

Original DOM geometry records match independent angular-ray endpoints before and after reopen. All seven original PNGs were inspected serially. The four decoded400x400 RGBA canvases were independently checked with a Python inverse-transform ellipse/half-plane oracle:39128/39137/39089/39526 sampled pixels, total156880, zero mismatches. Boundary exclusions and minimum interior coverage remain unchanged. See visual-review.json for image identities and observations.

792 application and11 print output members are bound by canonical receipts;183 recorded static responses match them, no external attempts/failures. The runtime verified full outputs before and after use. **The full output artifact was not downloaded or independently rehashed locally.** Reuse qualification of that artifact remains with integration. Browser version151.0.7922.34, Node22.23.5. All recorded #380 context/browser/static-server cleanup and owned-tree closure checks passed; no local GUI/capture session was opened.

The original scoped files are retained byte-for-byte under original/ with `-text`; retained-files.json lists them. The complete shared ZIP remains at `C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/joint-c2-browser-46416788828/original-proof.zip`. No #27 browser profiles/data were copied. To reproduce the complete archive audit, run `python -B audit.py ORIGINAL_PROOF_DIRECTORY REQUEST_JSON` from a checkout with the pinned Git objects and Pillow. The proof directory must contain original-proof.zip, inventory.json and unpacked/. The request bytes are also retained as original/request.json.

This is not a fresh SXC conversion/import, native Windows/Linux/macOS or standalone-app pass, app print-dialog/full-PDF acceptance, general image/GIF fidelity, or a combined #380/#27 PASS. Existing form/control/font-substitution notices remain visible. Native platform owners and integration retain their outstanding checks and issue disposition. No issue status, main, tag or publication was changed.

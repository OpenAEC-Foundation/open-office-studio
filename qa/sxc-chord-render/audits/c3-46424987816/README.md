# C3 #380 browser, XML and separate print-component audit

**PASS within #380 scope**, on actual C3. The shared job also concluded success; independent #27 functional acceptance stays with its owner. This does not reuse the earlier C2 acceptance as a C3 result. C2 audit a302017d and its joint failure remain separate.

- Application: `9a9bdbab5692ea444030a2e8e5ba7a9be7e58280`, tree `10d9689f84d53f30118a1a5f06a8dd086a5d9854`, version2026.48.2.
- #380 producer: `1ae258fb44e57b9341888df48ab4d90c4aee270a`, tree `c5bf1e19184faae091dda18db079642e03587ce1`; manifest768e9335.
- Admin: `54960e390c11f097125ecccaced79e783473a436`, tree `2130b2acaff362a3db1e48524fb7fd89622a9b62`. Designated #27 consumer b6eb651b is independently owned.
- [Run46424987816, attempt1, job141869543148](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/46424987816/job/141869543148): **success**.
- Original proof15381855180:2118859B, SHA256 `ebe758a38e73494f71eb81fb2aa2d5dc07e7e6b9a409065a952f860fe2e2e8e7`. Official expiry2027-02-28T13:06:07Z. The existing local ZIP was reused; official digest, workflow head and attempt1 job were checked using small read-only API metadata, retained in official-api.json. No download was performed.

`audit.py` independently verifies all425 archive members against the original inventory and extracted bytes, pinned source/producer/admin/request, allocation, immutable clock, source/helper Git hashes, canonical build receipts and recorded static-response hashes. `audit.json` is its canonical UTF8/LF result. The copied originals retain exact bytes under `-text`; retained-files.json lists their hashes. No #27 browser profiles/data are copied.

Actual optimized Suite `/office/` exercised fixture upload, focus/Control/save preflight, cell edits, Undo/Redo, three real XLSX downloads and closed-context fresh reopen. The independent XML oracle parses all three files: C13=`Note attached`, full H1 marker, I1=`40+2`/cached42, empty remaining sheets, original21 package parts and byte-identical styles/drawing/anchor/group/control/media/comment parts. Preflight preserves20/21 parts; edited/reopened preserve16/21. Ordinary changed workbook/relationship/cell parts are explicitly listed in audit.json.

All seven original C3 images were inspected serially. Angular-ray endpoints in recorded DOM geometry match before and after reopen. Independently decoding the four original400x400 RGBA canvases and applying the inverse-transform ellipse/chord half-plane oracle gives39128/39137/39089/39526 checked pixels, total156880, **zero mismatches**. The original boundary exclusions and minimum interior coverage remain unchanged. Visual observations and image hashes are in visual-review.json.

The source receipts bind792 application output files and11 component output files. All183 recorded static responses match those receipts; external attempts/failures are absent. Runtime full-output checks before/after are recorded. **The complete output artifact was not downloaded or locally rehashed by this auditor.** Integration owns any full-output artifact reuse qualification.

Frontend, print-build, browser-print and runtime independent-XML stages each exit0 with ownedTreeClosed=true. The single pre-checkout clock retains17-minute work,19-minute cleanup and20-minute upload ceilings, with6/4/6/1 phase caps; all audited stages end before their own deadline. The supervisor completed137222ms after the original clock. Context/browser/static-server cleanup is true; browser151.0.7922.34. No local GUI, capture, app build, new host, CI run or server was launched by this audit.

To reproduce, run `python -B audit.py ORIGINAL_PROOF_DIRECTORY REQUEST_JSON` from a checkout with the pinned Git objects and Pillow. The shared directory is `C:/Users/alper/Desktop/Documents/ChatGPT/code slaafjes/.local/joint-c3-browser-46424987816/`, containing original-proof.zip, inventory.json and unpacked/. Request bytes are also retained as original/request.json.

Scope limits: fixed modern converted XLSX, no new SXC conversion/browser import; separate exact-source production canvas component, no native app print-dialog/full-PDF acceptance; no general image/GIF or all-object fidelity claim. The existing control/font-substitution notices remain visible. Windows/Linux/macOS native acceptance, #27 audit and issue disposition stay with their assigned owners. No issue status, main, tag or publication was changed.

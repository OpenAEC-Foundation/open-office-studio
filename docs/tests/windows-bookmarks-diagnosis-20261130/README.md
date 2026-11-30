# Bookmark Go To: confirmed text/session coordinate mismatch

The retained P5 Windows run45406084338 inserted BODY_ at visible index4 while BodyTarget is stored at text index5. Independent real-engine reproduction now explains it: a preceding table is one block embed in body:p0, so the raw paragraph length is17 while visible text length is16. Bookmark metadata uses visible offset5; the actual Go To adapter passes5 directly to session.setSelection, where the preceding block is counted. That raw location therefore inserts before the space, at visible index4.

The actual product adapter regression has **one expected-behavior FAIL and two controls PASS** on source canonically equal to candidate7d34e682694dd5c9f4afaf525abd1627863e9883. Its real Yrs selection supplies the input coordinate; the view/focus/scroll methods are mocked and this is explicitly a Node engine test, not a native C pass. The failing output is exactly BODYBODY_ target tail. Controls: table-cell raw5 and moving the same body paragraph before the table both insert at5. A separate raw6 diagnostic on the original fixture also inserts at5; this is not a general offset+1 fix.

Reproduce the red regression with:

    pnpm exec vitest run --config scripts/bookmark-coordinate-probe-20261130.config.mjs --reporter=json --outputFile=.local/bookmark-adapter-regression-20261130.json

Run the independent oracle/coordinate controls with:

    node --test scripts/bookmark-coordinate-diagnosis-20261130.test.mjs scripts/windows-bookmarks-oracle-20261130.test.mjs

`review.json` and `engine-proof/` retain the four exact output DOCX files, original red test result, audit and source/kernel/fixture binding. `source.docx` is the unchanged original synthetic fixture, SHA b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d; prior-offset4.docx is the retained actual Windows result. Source/kernel inputs are C-equivalent; no product code, native app, installer, main, tag or release was changed.

The three-route/body-cell native C matrix is planned but NOT RUN and has no host allocation. Original P5 failure remains unchanged. No bookmark CRUD support, different navigation families or platform acceptance is inferred.

Tracked as [issue401](https://github.com/OpenAEC-Foundation/open-office-studio/issues/401), labels tekst/bug/ui. No product fix is included; native candidate7d34 verification remains pending.

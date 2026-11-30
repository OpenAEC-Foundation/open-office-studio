# Disabled Writer whole-document copy practice

Only preparation; no host, app, clipboard or native case has run. The executable case needs a separately reviewed native consumer and a fresh allocation before it can be enabled.

The exact synthetic fixture is copied byte-for-byte from 37ec6d04bbf9c21442a5c555605f5c132c3954cb, docs/tests/issue366-20261124/retained/source.docx: 37049 bytes, SHA256 35150d501d9775a2484207cef0de22ab579f0345504780695c442355779f1ab7. Independent qualification finds 20 body paragraphs and no inline controls. This is not the missing original user document for #366.

The prepared case uses actual pointer focus and keyboard Ctrl+A, Ctrl+C, Ctrl+End, Ctrl+V without an extra Enter, three rounds. The independent model joins the last and first copied paragraphs and compares every saved character and paragraph. It checks the third paste with one Undo/Redo and retains failures. Visible page counter, DOM page geometry and screenshots are observations, with no 15-page or historical layout expectation. It requests normal exit and a new process with exact closed-file SHA and independent XML, and keeps the source unchanged. No engine setters or clipboard-content setters are used.

Four portable checks pass, including missing-text, reordered-paragraph, extra-Enter, inline-control rejection and disabled-before-input. They are not native copy/history or page-counter acceptance. The native wrapper, exact C3 package binding, absolute budget/cleanup, lifecycle and root allocation remain open. Table practice stays with the separate existing owner. No live workflow or enabled request is provided.

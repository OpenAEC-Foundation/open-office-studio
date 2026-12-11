# Writer #435 source-bound immediate-paste probe

Adapted from the existing repository's qa/writer-433-production/case.mjs at 415225292520b34cb2f8d89dd442d8bbfca11f1f. The #433 fast-pair scenario is excluded; this probe types CONTROL: and immediately performs ordinary rich paste, with no Save, read, flush, focus operation or delay between them. The real downloaded DOCX and image are retained before the format assertion.

Parent integration operator owns the immutable app/build receipt, isolated CI clipboard host, absolute 15-minute clock including at least two minutes of cleanup, browser and preview process. Importing the module starts nothing. This module must not be used by setting CI on the user's PC. Diagnostic output is separately labeled; its transform only logs existing reads, without new flushes or mutating editor APIs.

Completion observation: a passive DOM observer records the first mount of `.tekst-plakopties-knop`, whose product JSX is reached only after `naPlakken` has applied formatting and called `setPlak`. The original `immediate.docx`, PNG, projection and initial assertion are retained first. One separately named `after-completion.docx` is then saved without editing. A failing initial assertion remains a failing case even if that later checkpoint passes. This distinguishes a possible save/post-format race from range corruption; it does not prove either cause on its own.

Completion records also inspect actual added-node subtrees, including detached buttons removed before callback delivery. Receipt timestamps denote observer delivery only, not exact DOM mount time. The serialized production observer callback itself is exercised by the removed-before-delivery controls.

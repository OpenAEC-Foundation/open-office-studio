# Independent retained native data audit — #437

This proof records available Windows native outputs, without running an app,
controlling the GUI, or borrowing the old version's result for the new version.
Run `audit.py` with Python from this checkout to reproduce the byte checks.

The immutable canonical seed has 7,579 characters. Old-version final, Undo and
Redo exports contain exactly 8, 4 and 8 copies, respectively: 60,632, 30,316 and
60,632 characters in one paragraph, without tables. Every ZIP member is hashed,
all XML/rels parse, internal relationship targets resolve, and recorded export
hashes match the operator's assertions. The old working `old-preflight.docx`
has since changed and is byte-identical to `old-redo.docx`; the fixed seed and
saved preflight checkpoint provide the baseline instead of that mutable path.

Old source `0be1dd25` and pre-performance main `9d58401a` have the same tree
`388f49ab`. New source `06463900` and merged main `588978d5` have tree
`1a641900`. The new installed-identity record and preflight process/path/birth,
normal exit and exact seed checkpoint are retained. The initial receipt does
**not** accept the new version's large-document/history case.

Process records attest normal observed exit 0 without force for old preflight
PID 19328, old reopen PID 2464 and new preflight PID 28700. Old large PID 22916
also has an exit-0/not-forced record, but its executable path/birth are absent
from the supplied evidence; no stronger process/source claim is made. The
fresh old reopen title refers to the working file (equal to retained Redo),
not a new export of the separately saved final snapshot. Earlier forced cleanup
of unused launcher 3464 occurred before document/input testing and remains a
separate retained observation.

Pixel/timing analysis belongs to the sole native operator. These retained
events and outputs establish the stated data assertions, not a continuous
receiver trace, signed release acceptance, the original #366 reproduction, or
an independently exported fresh-process readback. The auditor started no GUI,
capture client, app, download, build, host, or monitoring process.

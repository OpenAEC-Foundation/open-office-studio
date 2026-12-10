# Q3 macOS read-only addition and completed browser disposition

Same frozen APPd4ae9aeb/tree90c6, QA41522529 and casea9e79c. Original run48527828777/
attempt1/Mac149087128123, artifact16399316269/1217698B/
SHA4a1ec30c418660321ca788f9ccf8d9227d3d0177ea06f3f997579933bdc70633.
Root's whole-archive/CRC check is reused; no new GET or independent archive
download claim. All eight actual DOCX files and hashes, two original PNGs,
reports, key/paste MIME/focus/stages and cleanup receipts were read locally.
The independent offline XML reader was reused unchanged. Only result metadata
and this documentation were added; no app, case or reader-code change.

Both original cases remain **FAIL**, with keyboard gaps3.3ms(root) and2.9ms(hosted).
Ordinary rich control and both persisted prefix gates are exact. Each actual
fast paragraph is only `FAST: BOLD ITALIC tail`: one contribution, with correct
ordinary bold6–9 and italic11–16. It is not the Windows/Linux-hosted pattern of
two contributions with emphasis misplaced onto the first. Both failure PNGs
confirm the single correctly emphasized contribution and retained rich control.
The untouched fast DOCX was retained before the exact-text assertion failed.

The passive log contains three trusted Meta+V keydowns with shift sequence
false/true/false, all on the actual editable body, but only **two paste events
total**. One is the ordinary rich control; the other follows the final ordinary
Meta+V. Both carry plain+HTML. There is no captured paste event in the interval
from Meta+Shift+V to the final Meta+V, and no plain-only paste event anywhere in
that log. The observer remains below its200-event cap. Clipboard readback is
exact, Mac document-boundary receipts identify Meta+ArrowUp/ArrowDown, and all
focus witnesses are correct.

Thus the intended plain-paste DOM event/one-shot consumption was not directly
exercised as it was on Windows/Linux. The saved single contribution does not
prove Writer lost one of **two delivered** pastes. These receipts do not observe
beforeinput, internal flag/range, asynchronous callbacks or OS/browser shortcut
dispatch. Cause remains unqualified: no #435 equivalence, product text-loss or
#433 flag-regression claim. The original strict two-contribution expectation and
both FAIL reports are retained. Undo/Redo/fresh-context remain **NOT_RUN**.

All original context/browser/server cleanup receipts are true, with no page or
denied-network errors. This author started no browser, clipboard, host, GUI,
screen recording, download, retry or new functional test.

| Q3 route | Actual bounded result | History / fresh-context save-reopen |
| --- | --- | --- |
| Linux root | PASS, correct plain then rich at19.9ms | PASS |
| Linux hosted | FAIL, rich formatting on first contribution at7.8ms | NOT_RUN |
| Windows root | FAIL, same misplaced emphasis at14.1ms | NOT_RUN |
| Windows hosted | FAIL, same misplaced emphasis at8.3ms | NOT_RUN |
| macOS root | FAIL, only one contribution and no observed plain-paste event at3.3ms | NOT_RUN |
| macOS hosted | FAIL, same missing delivery qualification at2.9ms | NOT_RUN |

This completed audit covers27 actual DOCX files and seven original PNGs across
the six routes. It is not all-platform/native acceptance. Root retains the
source/package/build proof and issue/intake authority. No new issue, source fix,
test relaxation or further allocation is implied. A possible future QA-only
proposal is to classify missing paste-event delivery explicitly **after** the
untouched fast download, without actions between keys or changing the strict
content expectation; it was not implemented here.

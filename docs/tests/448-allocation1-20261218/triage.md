# #448 allocation 1: bounded read-only Linux/Mac evidence audit

Run 50259328069, attempt 1; application 747f0bc7244a5d56bdaceaa6374f2b4d4df74eea,
tree c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb; QA
6dedc77d68fae0c930520f77dec2168073ed4d99. The loaded consumer's Git bytes equal
the reviewed 7c71b0d8 consumer. This does not qualify today's main as repaired.

Only existing local original ZIPs were read, under the Desktop workspace
`.local/integration-20261218/feature447448-allocation1/artifacts/`.
Whole ZIP bytes/digests, every member's CRC and SHA, local official API metadata,
application/source pins, retained outputs and recorded cleanup were checked.
`audit.json` contains exact inventories, per-output independent XML results and
the original Mac error. There was no GET, host, GUI, browser or test run here.

| Platform | Result within this scope |
| --- | --- |
| Linux job 155013777900, artifact 17210281207 | Both `/` and `/office/` PASS; 30 actual XLSX files independently match the strict value/formula/cache/style/locale oracle. Both locale-only save → close → fresh-context input arms complete. Nine contexts per route record closed; actual saved/input SHA links and trusted Enter/locale-change observations retained. |
| Mac job 155013777795, artifact 17210021958 | `/` preflight and both original-locale cases PASS; all 10 actual XLSX files independently match the same oracle, including Undo/Redo/fresh reopen. The added locale-only arm FAILS, so the overall Mac result remains FAIL. `/office/` is NOT RUN in this artifact. Seven contexts record closed, including failed context 7. |

These are production-browser checks, not native app acceptance. Build-receipt
source/tree and the 11 recorded product hashes match; complete served production
assets are not retained for a second independent inventory. Browser/context/server
closure is recorded by the child/parent; it is not native normal-exit/newPID proof.
Linux route supervisors record exit 0/no signal/no timeout. Mac's route supervisor
records exit 1/no signal/no timeout for the explicit test failure. No native app
crash is inferred. Windows is outside this intake and was still running when
assigned; no result is inferred from these other hosts.

## Exact Mac boundary

The error points to consumer **line 86**, the **post-key** `field.inputValue()`.
It does not point to the initial locator read at line 80.

Source control flow, in order (identical on reviewed 7c71 and executed QA6ded):

1. Meta+1 transport completes; exact Format Cells › Number dialog is visible.
2. The exact locale SELECT is found and its initial value is en-US (line 80).
3. Its complete ten-option value/order assertion completes (lines 81–82).
4. Existing Q4 guarded physical click and actual SELECT/document focus assertion
   complete (lines 83–84).
5. ArrowUp, ArrowUp and Enter transport calls all resolve (line 85).
6. The same locator cannot be resolved during the subsequent 8-second read
   (line 86). No mismatch value is returned. No locale-only save is reached.

The first five conclusions follow from the sequential source and exact throwing
line, not from retained failed-context event/DOM observations. Context 7 has **no
trace**. Its actual selected value after arrows, trusted key/change events,
activeElement, dialog DOM and URL after Enter are NOT OBSERVED. There are no
failure PNG/DOM members. Therefore neither “Mod+1 failed” nor “the SELECT was
never found” is supported; disappearance, locator/context changes and their cause
are still unproved. Unicode title bytes are correct U+203A, not a corrupted title.

Source-qualified hypothesis only: `GetalVenster.tsx` wraps the SELECT in a form
whose `onSubmit` invokes `toepassen()`; successful application closes the dialog.
The SELECT's own `onChange` only sets locale state. `Paneel` stops key propagation
and prevents default for Escape, not ordinary Enter. An implicit submission
around the final Enter is a plausible explanation to test, not an observed
Mac event, product bug, source regression or confirmed browser behavior.

## Smallest proposed follow-up — not implemented or authorized here

Do not change Mod+1, the selector, expected values, timeouts, final OK, saved XML
or the successful Linux route. First make the existing Mac SELECT sequence
observable: bounded passive receipts immediately before/after its existing
pointer and each of the three keys, written before post-key assertions. Capture
the exact dialog/SELECT count and visible/value/focus state, document focus/URL,
intended workbook and a capped window-capture trusted key/change ledger. Capture
the same bounded failure observation before closing the failed owned context;
retain the original exception if observation is unavailable. Use the existing
work/cleanup clocks, no extra actions, timer, retries, focus/value/model setters,
fallback selectors or success mock.

A future explicit root allocation could distinguish whether the SELECT changed,
whether Enter submitted the form, or whether another boundary occurred. A
Mac-specific functional input change needs that evidence or a separately
reviewed deterministic source contract first. There is not enough retained
failure evidence to justify one now. All original FAILs remain unchanged; no
consumer/product edit or execution authority is included in this receipt.

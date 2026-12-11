# Writer #435 — stopped for laptop reboot

Work is stopped at the user's request. Automatic resume is disabled. Other computer remains the release owner.

The product-only commit is 92df2495e650496d1dfb4c0dc0cde3786ebb8483 on codex/issue435-20261211, based on main6b3. Six product/test files changed; earlier ancestors only contain the separately frozen baseline QA. 61 targeted Windows Vitest checks and TypeScript pass. The independent source review is SOURCE_TEST_PASS_WITH_LIMITS, not functional acceptance. Nothing from this task has been merged to main or published.

The ordinary Linux baseline and a separately instrumented three-read diagnostic reproduce the error. The actual old capture starts at0, then the existing flush ends at25 and reads CONTROL: BOLD ITALIC tail. Both ordinary saved outputs remain incorrectly formatted after UI completion. Original full browser evidence belongs to the integration coordinator; no duplicate download was made here.

**Not main ready. Next resume must first handle the unresolved Save As interaction:** global keydown/beforeinput guards may cancel pending formatting while the real filename is filled. Keep the immediate-prefix production test unchanged; do not insert an earlier Save, wait or alternative workflow to bypass it. Later typing/consecutive rich-paste omissions and absent candidate platform checks also remain open. No further experiment is authorized automatically after reboot.

No local GUI, browser, preview server or capture client was started in this chat today. All own command sessions and the source reviewer are complete; private Node sessions were destroyed. Integration chat has been explicitly told to stop its own jobs and agents and save its handoff. Its final stop confirmation is tracked separately.

See handoff.json for exact pins, known limits and raw API-contract evidence. The private prototypes under .local are superseded research, not a finished application fix.

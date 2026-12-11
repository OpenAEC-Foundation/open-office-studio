# Writer #435 — resumed after the user restart

The user explicitly resumed the task on11December. The prior stop handoff remains an immutable historical checkpoint. Hard stop15:20CET; the integration chat remains the sole candidate/main operator and the other computer owns releases.

The Save As correction is a74d92a7. The coordinator selected its39ad9142 variant with two explicit #433 intent resets; do not stack the alternative1eda8df2 on top. The document-identity correction is the separate product leaf6a83215ee4f3446b06598695cc9f978375a0be6a, which can be cherry-picked without the earlier alternative or baseline QA ancestors.

The SDK's actual ref factory returns a new paged-editor handle for layout changes. Both handles continue reading the same session ref, including after replacement. The previous strict handle equality was therefore invalid. The product now checks the exact document session, live original input/context, raw/version/anchor/final guards; error aliases follow the session too. The checked SDK source and actual factory are hashed in api-contracts/handle-identity.json. This is a Node SDK contract, not browser/native acceptance.

66 targeted Windows Vitest checks and the complete TypeScript check pass on6a83215e. The coordinator's separately frozen combined candidate includes #433, this fix and independent actual-effect tests. Its ordinary browser/platform acceptance remains the source of truth; these unit results are not a main-ready claim. No local GUI, clipboard, browser or capture has been started here. No main merge or release was performed here.

Reproduce only the bounded SDK factory contract with node docs/tests/writer-435-range-20261211/api-contracts/handle-identity-probe.mjs, using a fresh .local output. It does not start the app.

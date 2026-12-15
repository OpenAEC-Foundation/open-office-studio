# Navigator447 portal observer closure

Exact `d711e0ad364a7e4d57687c6b4bf403d09f337f2a`: **SOURCE_PORTAL_OBSERVER_CLOSURE_PASS_WITH_RUNTIME_OPEN**. Actual30 observer/production-adapter-source checks and22 existing pure checks pass. Full old consumer is reconstructed by reversing only the observation delta. No setters or changed input/history/save/reopen criteria.

Locked source creates its textarea directly under document.body. This closes the old wrapper-ancestor assumption in QA; actual browser focus/navigation remains unproven and all earlier live failures remain unchanged. Single-document fresh-context contract only.

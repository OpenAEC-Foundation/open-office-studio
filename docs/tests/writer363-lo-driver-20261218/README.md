# Writer363 Lao selector correction for PR458

On `bcfe528b`, Windows, Linux and macOS passed English and Dutch, then timed out looking for an English “Styles” tab in Lao. The Linux screenshot shows the localized interface. The original [browser run](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/50292486170) and the Linux and Windows reports document the failure.

The test now checks the exact tab, group, pane, Modify Style, New Style and Style Set labels in each of the three languages. The Lao group and tab have different names. Unknown test locales fail immediately. The fixture, timeouts, build checks and cleanup remain unchanged.

All 69 targeted tests passed, including translation bundle, style name and server rendering checks. Node syntax checks passed. Browser results are tracked separately on [PR #458](https://github.com/OpenAEC-Foundation/open-office-studio/pull/458).

# Independent review: workbook-region Ctrl+Enter input (#448)

Source `49c2b35559e1ea9d21d1bfa2cb0d54dfad34cc7d` passes source review and 34 targeted Node/WASM checks, including seven independent controls. No material finding remains. The application preserves raw input for its existing localized core path, retains formula shifting and applies one transaction.

The initial structural-format comparison failed four cases because `captureFormat.sourceFormats` changes provenance fields across serialization (`derived_from` versus `source_xf`). Original failures and raw observations are retained. The final oracle checks every resolved format property, public effective format, display text and saved/reopened values; all pass. This is a review-oracle correction, not an application fix.

Actual browser/native focus, shortcuts and application save/reopen remain pending. The author TypeScript result is reused at the exact same qualified source. No GUI, clipboard, host, build, CI or main/release operation was performed by this review.

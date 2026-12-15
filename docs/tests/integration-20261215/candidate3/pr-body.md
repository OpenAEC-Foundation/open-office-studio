CalDAV discovery now deduplicates normalized calendar addresses, Writer Navigator reads fresh paragraph spans without fetching full paragraph text, and Spreadsheet Ctrl+Enter uses the workbook's regional input rules. For example, entering `1.234` into an en-US selection keeps `1.234` instead of converting it to `1234`.

Refs #444, #447, #448. This candidate contains the reviewed CalDAV change from #445. The Presentation layout change from #446 is excluded because its preceding title-edit checkpoint adds an unexplained AutoFit change.

Frozen application: `747f0bc7244a5d56bdaceaa6374f2b4d4df74eea`, tree `c7bc319ecce3e49001aeb7e8eecec6d4cc6b39fb`, based on main `f7681531b1921820d84f06d5c2f50e32cb772f3f`. All seven source/test files match their independently reviewed inputs.

Validation: 90 targeted tests pass with no skips; full non-incremental TypeScript check passes. Windows, Linux, macOS and browser combination checks on this exact point are pending. Existing isolated function benchmarks and native/WASM tests are not presented as UI acceptance. No main merge or release is authorized by this PR.

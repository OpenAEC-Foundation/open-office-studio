# Independent actual #435 window-order attempt audit

**AUDITED_REAL_FAILURE_FOREIGN_HIT_AFTER_ACCEPTED_OWN_ORDER_REQUEST.** Run [50258127826](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/50258127826), attempt 1, job `155009740037`, executed frozen QA `c5c2319e` on historical unsigned C2 `55944b64` / tree `daa88666` / version 2026.50.1.

The original artifact `17208844911` is preserved: 182038 bytes, SHA256 `6f2932ebe7a801d69597bc03d750ec29762b2bb7d2a7de0b9525be4a4fda7de3`. All 15 central-directory names/CRC/size/SHA matched the extracted originals and manifest. Run/job/attempt/nonce/source/package identity and 26 QA/helper Git-byte hashes were independently checked. No second download occurred.

First PID 7924 delivered all 26 preflight events, saved exactly `PREFLIGHT 435` (13 characters) in one ordinary run with unchanged template styles, and closed normally with code 0. The original preflight PNG agrees. New PID 6400, born after that exit, rendered the saved text in the original failure PNG but did not qualify subsequent native interaction.

Its unique document root is `327778`. The native ordering request targeted that exact root with flags `0x213` and returned true. `orderError=0` is an unfilled success-path field: source does not populate it from Marshal.GetLastWin32Error after success. The return alone does not establish a particular actual Z-order change.

The retained DOM point `(315,352)`, viewport/client dimensions `1028×779` and DPI96 qualified. ClientToScreen produced `(323,353)`. After the accepted ordering request, the first physical hit still returned root `131386`, which equals the recorded foreground HWND/PID2844 rather than own root327778/PID6400. This is the rejecting ValidatePoint condition. No descriptor identifies the foreign window's class, owner or topmost status, so those causes are not inferred.

The frozen source stops at that initial hit validation, before cursor placement, the second physical hit or SendInput. Cursor `(0,0)`, secondRoot zero, inserted zero and cleanupInserted zero are therefore unfilled defaults, not failed runtime results. No click down/up or partial-release cleanup occurred on this failing path.

Canonical clipboard preparation, rich paste, untouched 25-character DOCX, Undo/Redo and main-case normal-close/new-PID acceptance were not reached. The second app required forced cleanup and exited with code 1. Both supervisors recorded FAIL without timeout and observed their owned root exit. Browser disconnect, policy restore/readback return zero and parent cleanup are reported. This is not a native PASS, a product formatting/save regression, a global process inventory or an installation-deletion proof.

The exact ZIP retains both original PNGs, DOCX and complete native/process receipts. Raw metadata and the independent XML/hash/process audit are preserved alongside it. No reviewer local GUI/clipboard/capture, desktop API, driver edit, app build, package download, host/dispatch, retry, issue or main write occurred. No further experiment is authorized by this audit.

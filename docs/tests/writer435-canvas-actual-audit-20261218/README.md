# Independent actual #435 canvas-attempt audit

**AUDITED_REAL_FAILURE_FOREIGN_ROOT_AT_INITIAL_CLICK_POINT.** Run [50257068434](https://github.com/OpenAEC-Foundation/open-office-studio/actions/runs/50257068434), attempt 1, job `155006232339`, executed QA `0ecf4ea6` on historical unsigned C2 `55944b64` / tree `daa88666` / version 2026.50.1.

Original artifact `17208348323` is retained: 182064 bytes, SHA256 `918dd52a2f1ddd19a9313de79b2f2dd8ce71d7eeb1daf219debbccdd71f84b87`. All 15 central-directory members/CRC/size/SHA matched the extracted originals and manifest. Run/job/attempt/nonce/source/package identity and 26 QA/helper Git-byte hashes were independently checked. No second download occurred.

First PID 3976 delivered the complete 26-event preflight, saved exactly `PREFLIGHT 435` (13 characters) in one ordinary run with unchanged template styles, and closed normally with code 0. The original preflight PNG agrees. New PID 9704, born after that exit, rendered the persisted text in the original failure PNG but did not qualify subsequent native interaction.

For that second process, DOM point `(315,328)` and viewport `1028×779` match the native client dimensions at DPI96. ClientToScreen produced physical point `(323,329)`. Its first physical root hit was `131418`, while the qualified own document root was `917886`. The hit root equals the recorded foreground HWND, whose PID is 9852 rather than own PID 9704. This is the rejecting ValidatePoint condition. The foreign window/process is not otherwise identified, and its identity or reason for being at this point is not inferred.

The frozen source stops at that initial validation **before** cursor placement, the second physical hit-test or SendInput. Therefore cursor `(0,0)`, secondRoot zero, inserted zero and cleanupInserted zero are unfilled fields, not observed failed cursor/click API returns. No down/up or partial-release cleanup occurred on this failing path. The current native pre/post observations still show a qualified own root and a foreign foreground root.

Canonical clipboard preparation, rich paste, untouched 25-character DOCX, Undo/Redo and main-case normal-close/new-PID acceptance were not reached. The second app required forced cleanup and exited with code 1. Both supervisors recorded FAIL without timeout and observed their owned root exit. Browser disconnect, policy restore/readback return zero and parent cleanup are reported. This is not a product formatting/save regression, a whole-test PASS, or a global process/deletion cleanup proof.

The exact proof ZIP retains both original PNGs, DOCX and all native/process receipts. Raw metadata and the independent XML/hash/process observations are preserved. No reviewer local GUI/clipboard/capture, desktop API, driver edit, app build, package download, host/dispatch, issue or main write occurred.

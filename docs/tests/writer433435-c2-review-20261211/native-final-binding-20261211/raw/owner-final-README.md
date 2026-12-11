# Windows native C2 — 11 December 2026

Application `55944b6442c90074f53e9c02659993582a575710`, tree `daa88666552ce6194da294643d77d0e9c0b1616a`, desktop producer `48761149346/1`, Windows job `149901111493`. The complete downloaded Office/report archives, member CRCs and package report matched. The actual installer and installed executable were NotSigned developer binaries. No release was created here.

The user explicitly made the PC available. One local operator used the public Sky UI API and synthetic files only. The external source was a local HTML page displayed and selected in a separate, owned Brave window, then copied with Ctrl+C. There was no programmatic clipboard replacement or application model setter in the qualified cases.

Results preserved in `report.json`:

- Preflight: literal Writer text, Save As at the physically typed requested path, exact saved XML, normal process exit and visible reopen in a new PID passed. An earlier `set_value` filename attempt displayed the requested path but saved at the previous synthetic directory; that driver/path attempt is not a product storage diagnosis.
- Ordinary rich control: the actually delivered prefix was `CONTROL:` without a trailing space. The later paste saved exact `CONTROL:BOLD ITALIC tail`, with the prefix plain and only the expected payload characters bold/italic. This is a **delayed control**, not the original immediate-prefix case.
- No-prefix Paste Options: a fresh Normal document received the real external rich paste. The visible Paste Options menu and Keep Text Only item were clicked before any save. The saved DOCX contains exactly `BOLD ITALIC tail`, all sixteen characters plain.
- Slow plain→rich control: the two separate tool calls had a measured 5,149 ms gap. Saved text and formatting passed; this does not meet the fast timing condition.
- Fast plain→rich: exactly two consecutive public `sky.press_key` calls delivered Ctrl+Shift+V then Ctrl+V in one bounded cell. The full public API window was 141 ms. The saved DOCX contains exactly two payloads, the first entirely plain and the second retaining bold/italic. Ctrl+Z saved an empty document; Ctrl+Shift+Z restored the exact original text/style projection. A new process visibly reopened the actual saved file and saved the same projection again. The API window is not an independently measured physical event interval or rendering latency.

The original canonical immediate `CONTROL: ` prefix case remains **DELIVERY_NOT_QUALIFIED in native Windows**. The first `type_text` call replaced the copied HTML with the prefix, producing preserved `CONTROL: CONTROL: `. A later long sequence of public key calls exceeded the bridge's ten-round limit; the following observation hung and the owned runtime was reset. Only `CONTROL:` had been delivered when inspected. Neither attempt is a product failure, and the delayed control does not replace them. The coordinator retains the independently passing canonical browser cases on both routes and all three OS hosts separately.

Process path/birth/exit receipts cover PIDs 25396, 15164 and 16164; all observed exit code 0. The final own Office process closed at 10:59:50 UTC. The own HTML browser window was closed and the returned own-window inventory was empty. The user's original browser window was left open. Final own kernel reset was confirmed at 11:00:07 UTC. No extra capture was started to check the yellow border; complete helper-resource release and disappearance of the border were not independently observed.

The SDK conditional context report is retained as a separate Node/WASM contract. It shows what a context read returns *if* source formatting already exists; it does not establish an HTML-route regression. The actual no-prefix Windows Keep Text Only case above passed.

All retained files have byte lengths and SHA-256 hashes in `report.json`. The large installer/archive stays in the local test-build directory; its bindings and actual identities are retained under `package/`. This evidence makes no full-suite, macOS-native or Linux-native claim, and the author performed no main merge or publication.

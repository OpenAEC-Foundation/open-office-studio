# Retained Windows native partial output audit

This is an additive offline data audit of three immutable DOCX outputs and
three original images supplied by the sole Windows operator. The asserted APP
is C2 `55944b64` / tree `daa88666`; executable/package identity and final cleanup
are explicitly **pending owner evidence**, not inferred from filenames.

All three packages independently pass CRC, member safety/uniqueness, all 16 XML
parts, 13 internal relationships, and exact effective bold/italic projection.
Only `Normal` is used, with no inherited emphasis. `audit.py` reuses the already
retained offline package reader; it imports no application or SDK code.

- Delayed rich control: exactly **24** characters, `CONTROL:BOLD ITALIC tail`.
  There is no space after the prefix colon. The prefix is plain; bold occupies
  offsets 8–11 and italic 13–18. This is a delayed ordinary control, **not an
  immediate #435 acceptance result**.
- Keep Text Only: exactly **16** characters, `BOLD ITALIC tail`, with no effective
  bold or italic. The before/after images visibly support rich-to-plain behavior.
- Driver-failed output: exactly **18** characters, `CONTROL: CONTROL: `, plain.
  Preserve it as failed input delivery; it does not demonstrate a product cause.

Font evidence is limited but concrete: the delayed rich DOCX explicitly uses
Times New Roman on pasted runs; the Keep Text output explicitly uses Cambria.
The paired no-prefix images show Times New Roman before options and Cambria
afterward. Both use size 11 in the UI and default half-point size 22 in XML,
without run-size overrides. Thus these files describe the resulting fonts but
do not test a distinguishing size reset. No saved no-prefix *before* package,
clipboard HTML/font readback or pixel-font measurement is present in this
intake. Do not promote pure SDK conditional after-insert behavior into proof of
the actual native HTML route or universal font/size preservation.

All three original images were viewed without alteration. The delayed image's
mouse highlight partially covers the prefix; exact characters and offsets come
from saved XML. Original bytes and hashes are retained. The earlier complete
three-platform browser proof is unchanged. This reviewer started no GUI,
capture, clipboard input, browser, SDK, host, CI, build or download.

# Writer398: Linux-native WebKit word boundaries

Small product proposal from exact C2 fe4796f7/tree51d986, version2026.48.2.
Pure product commit cdbd970f09d546e851736f719ec9d90e16fb41e1 changes ONLY
src/tekst/bewerken/woordwissen.ts (+18lines). Queue, modifier, ordinary Backspace,
selection/table dispatch and all Presentation files are unchanged.

## Cause and bounded correction

The old punctuation-run boundary fits the recorded Windows input, but Linux
native WebKitGTK2.50.4 field references delete past punctuation/emoji to the prior
word start. C2 Writer saved `woord` and `Hoi ` while both native fields yielded
empty. Original sealed9-field input/selection/events/pins remain byte-identical;
old native FAILs and independent saved DOCX/XML were not relabeled as passing.

The [same-version upstream WebKit code](https://raw.githubusercontent.com/WebKit/WebKit/webkitgtk-2.50.4/Source/WebCore/platform/text/TextBoundaries.cpp)
searches previous ICU boundaries until an alphanumeric UTF-16 start unit, falling
back to0. [VisibleUnits caller](https://raw.githubusercontent.com/WebKit/WebKit/webkitgtk-2.50.4/Source/WebCore/editing/VisibleUnits.cpp)
uses this for previous-word position. These primary sources were read, not
independently bound to the distro ELF's build bytes. Local upstream SHA is absent.

Only Tauri-native + Linux platform + AppleWebKit without Chrome/Chromium/Edg/
Firefox uses that filter. Ordinary browsers, Windows/WebView2 and macOS keep the
exact old default helper/modifier logic. No global Linux-only UA behavior or SDK
rewrite. The actual C3 UA/platform/Tauri gate must be recorded BEFORE native keys;
the old9seal did not record exact UA. Synthetic unit profiles are not host proof.

## Actual local checks

44 targeted Writer tests PASS. Existing14 Windows vectors, mixed held queue and
ordinary trigger contracts stay;9 sealed Linux vectors match. Independent causal
offline replay: C2 old helper7PASS/2FAIL, patched9PASS/0FAIL; old14default vectors
remain14PASS. Helpers execute offline in an explicit synthetic context, not the
native app. Unicode/UTF16/grapheme/middle/start, browser/platform gating and real
transformed SDK selection/table-early-return/count/ordinary callbacks have explicit
session adapters. Table layout/caret and actual Undo/save are NOT certified by mocks.
Underscore/supplementary/Nd cases are source-derived, not native observations.

Next: independent review, then one future C3 package/native proof for the real gate,
Linux vectors plus UndoRedo/save/fullquit/newPID/XML and relevant platform checks.
No new build/CI/browser/native job, kernel update, table fix, issue close, main,
tag or release action occurred. Old C2/Linux failures remain preserved.

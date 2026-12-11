# Writer #433 — 11 December validation consumer

Base main6b3affdc39376ae0d99e43db52381f40e791bf4e,
treebc1d5a38051d6f0b07fc5ae8aa7f2a8a23cc416b, version2026.50.1.
Only this QA folder changes. Integration owns source intake, main, CI and actual
test allocation; the adviser is the only #435 product author. Frozen #433
product068b8595ad291364f285eaeb7f7c975a728374c0 is not modified here.

## Source compatibility

The current product file is byte-identical to the frozen fix's parent.
Read-only `git apply --check` passes against fresh main. Sixteen original actual
effect cases give13FAIL/3controlPASS on current main, and16PASS on the exact
immutable fixed source bytes in an own `.local` overlay. No product file was
edited. These are source-callback tests, not an actual new application build.
The QA copy changes only import paths and the explicit optional
`WRITER433_SOURCE_FILE` selector. Its default reads the actual product file;
before fix integration its13 failing tests are intentional evidence, not green
tests to merge without the fix. Preserve the original product's source tests;
run one qualified copy rather than counting duplicate cases as new coverage.

`input.test.ts` exercises the real shortcut parser against the functional Mac
packet, native Option chord and ordinary Meta+V. Together with the existing
MIME tests it passes; exact counts/reports and hashes are in `review.json`.
Linux is NOT_RUN locally because WSL is not installed. Parent integration must
qualify the actual combined source after #435 changes the shared paste adapter;
an overlay PASS is not acceptance of an unknown later candidate.

## Consumer and parent contract

Export stays `runWriter433({browser,url,fixture,output,budget,allocation})`.
There is no CLI, browser/server launch, build, download or execution approval.
Parent owns two exact checkouts, actual production build/inventory/envelope,
both `/` and `/office/`, private CI clipboard authority, absolute five-minute
case watchdog and browser/server cleanup. This author changes no parent file.

The consumer uses the real browser Clipboard API with known matching HTML/plain
data and records actual Chromium version. It opens the qualified empty template
via normal file input, clicks canvas and checks actual editable body ownership.
It types `CONTROL: ` and immediately presses ordinary paste, with **no prefix
Save, commit barrier, focus operation or sleep**. After downloading/verifying
that control, it navigates normally to document end, types the next paragraph's
`FAST: ` and performs plain then ordinary paste. There is no prefix Save there
either. The first fast DOCX is retained before delivery/content assertions.
Exact text, plain prefix/first contribution and rich second contribution remain
strict. Actual key gap must be positive and below1500ms, with three trusted
paste events, correct MIME and body focus. Missing/untrusted/wrong MIME delivery
is FAILED/NOT_QUALIFIED, never a successful product test or inferred text loss.

Undo must change the real document, Redo restore its exact text/b/i projection;
the actual Redo download is reopened in a fresh context and saved/checked again.
Five DOCX files plus original PNGs/report are retained. The XML oracle is for
this known fixture's direct bold/italic and controls, not arbitrary style
inheritance or complete DOCX fidelity. Parent must independently audit actual
XML and images. SW/external HTTP/WebSockets stay blocked; passive logs/failure
observation and owned context/CDP cleanup are bounded. No model setter, synthetic
runtime ClipboardEvent, clipboard shim, replay or repeat-until-success.

## Two explicitly separate Mac cases

The locked Playwright1.62.1 table supplies ordinary Meta+V's browser `paste`
command but no entry for Shift+Meta+V or Shift+Alt+Meta+V. Exact local package
and protocol hashes are in `mac-source.json`; the retained original Q3 actual
three-key/two-paste receipt is a negative classifier fixture. This explains a
test-adapter boundary, not the entire cause of every historical product result.

The native Chrome plain chord is Command+Shift+Option+V according to the
[Chrome team's description](https://chrome.googleblog.com/2010/09/tip-just-text-please.html).
Its actual Playwright delivery is **not** presumed. Its Option modifier does not
match Writer's existing CtrlShiftV intent setter. It cannot alone accept that
intent route. These controls never claim physical Mac shortcut acceptance.

| Named allocation | Additional fields | Qualified scope if it really passes |
| --- | --- | --- |
| Native chord control | `caseId: mac-native-chord-control`, `macPlainInputMode: native-chord` | Browser chord semantics/delivery only; Writer intent coverage false |
| Functional intent case | `caseId: mac-functional-cdp-intent`, `macPlainInputMode: cdp-edit-command`, `macEditorCommand: PasteAndMatchStyle` | Explicit browser functional input route; Writer intent modifiers true, no physical shortcut claim |

Each is a **new call/fresh context/fresh output**, separately approved by root.
There is no automatic transition, retry or fallback after native-control failure.
The opt-in functional case changes only the plain action. It uses public
`Input.dispatchKeyEvent.commands` with the exact editor command
`PasteAndMatchStyle`, declared in Chromium's
[command list](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/core/editing/commands/editor_command_names.h).
Playwright itself uses this [CDP command mechanism for Mac key input](https://raw.githubusercontent.com/microsoft/playwright/v1.62.1/packages/playwright-core/src/server/chromium/crInput.ts).
The installed protocol types explicitly reference that editor-command list.

The functional packet is Shift+Meta+KeyV with **no Alt**: the actual application
shortcut parser confirms it hits the plain-intent setter, unlike the native
Option chord. Browser-generated plain paste must then be trusted, plain-only,
on the actual body and contain the exact synthetic text, so consumption is
exercised rather than just stripping MIME while bypassing the setter. Ordinary
Meta+V remains Playwright's unchanged command. Modifier state uses Playwright's
existing keyboard; there is no second manager. Every command/request, actual
keydown/up, MIME/owner and time is recorded. An explicit passive first-event
acknowledgement (max500ms/rest budget) is allowed, but never a model/readiness
poll or sleep. Unknown command, missing delivery or wrong MIME stops that case;
there is no success shim. Command response alone is not delivery proof.

All29 pure Node controls pass; they are classifiers/negative XML/packet guards,
not runtime paste acceptance. Input transport, actual command acceptance and
both browser routes remain **NOT_RUN** until root binds the reviewed candidate
and allocates the real private host. No Windows/native/other-app claim is made.
Wind-down15:00CET, proof/cleanup15:10, hard stop15:20; no automatic continuation.

# Writer #433 — one-shot plain-paste fix and disabled production case

Product commit068b8595ad291364f285eaeb7f7c975a728374c0, based on current
mainba7df995831e25f3cce9d7881062e13718dbddc3 (2026.50.1).
Only TekstBewerken.tsx changes product behavior: consume the nullable intent
once after rich-only MIME normalization; cancel it on ordinary Ctrl+V or
Shift+Insert and when Writer ownership/readiness/lifetime is lost. No clipboard
API, MIME data, native bridge, shared runtime or unrelated editor change.
Refs [#433](https://github.com/OpenAEC-Foundation/open-office-studio/issues/433).
Root owns issue changes, independent review, integration and platform allocation.

## Source regression evidence

The actual production effect is extracted through the TypeScript AST and
executed with real shortcut matching and MIME parsing. Event/editor boundaries
are explicitly simulated; this is not browser/native acceptance. Sixteen cases
cover314ms ordinary follow-up, a second paste without a key event, an unconsumed
intent followed by Ctrl+V/Shift+Insert, Command modifier, repeated plain commands,
expiry, HTML/RTF-only redispatch, unrelated fields, hidden/read-only Writer,
empty paste and a no-longer-ready editor.

Before:13FAIL/3controlPASS on ba7. After:16PASS; the exact immutable product pin
was checked again with16PASS. Adjacent clipboard/parser/native-API mock tests:
79PASS across8files including these16 regressions. TypeScript passes. An initial
test-only MIME-array type annotation was corrected; its emitted JavaScript is
byte-identical to the original tested version. Raw before/after/fixed-pin/targeted
reports and canonical hashes are retained under evidence. Original ba7 callback
and actual native314ms/DOCX failures remain preserved by the prior review/root
issue; they are not relabelled as fixed-build acceptance.

WSL is not installed on this Windows host. Linux/macOS, production browser and
new Windows native package acceptance remain NOT_RUN here, for root to allocate
on one frozen combined candidate. No main/PR/issue-close/publication by this owner.

## Production case contract — not executed by this author

`case.mjs` has no CLI, build, server, download or browser-launch entry point.
The pending allocation remains false. Root may import `runWriter433` only after
independent QA review and a fresh isolated CI allocation. The parent must verify
the **actual combined** producer/source/tree/version, entire production output
inventory and receipt/envelope, start its loopback server and browser, qualify
the fixture from that same output, and enforce an absolute parent watchdog with
cleanup reserve. The supplied source/tree/receipt fields are recorded inputs;
this case does not replace those producer gates. No Vite dev/test bridge.

```
await runWriter433({ browser, url, fixture, output, budget, allocation });
```

- `browser`: parent's owned Playwright Chromium on a **private CI host**;
  `CI=true` is mandatory. This code cannot be used to manipulate the shared
  user's OS clipboard locally. Parent owns browser-process/server teardown.
- `url`: qualified loopback production URL. `fixture`: qualified empty DOCX
  template bytes. `output`: a fresh empty private case directory.
- `budget`: parent's absolute `{expiresAt, timeout(ms), check()}` budget, capped
  at the existing five-minute interaction window;
  `allocation`: fresh approved reference/source/tree/receiptSha256/deadlineMs.
  No standalone execution approval is implied by these instructions.

The case grants clipboard permission only in its owned contexts and writes
synthetic matching HTML/plain data via the **real browser Clipboard API**. There
is no page-local clipboard shim and no claim of another native application.
The only page helper records passive trusted keyboard/paste events. Document
input is actual canvas/keyboard/file-picker UI, with passive body-focus checks;
no model, React or engine setter.

Before the normal rich control it types `CONTROL: `, downloads `control-prefix.docx`
and checks independently that its sole paragraph is exactly that plain prefix.
It restores actual body ownership by canvas click and the source-qualified
document-end shortcut, checking the active editable body textarea after that.
It then downloads a normal rich control (bold BOLD, italic ITALIC, normal tail).
Before the fast pair it similarly downloads `fast-prefix.docx`, proving the
unchanged rich control and a second paragraph containing only plain `FAST: `,
and restores/checks body ownership and document end again. No arbitrary sleep,
poll until green, failed-control retry or model setter is added. A failed prefix
gate stops the case. Persisted XML and DOM focus qualify these checkpoints;
they do not directly observe the engine's session-selection state.

It then performs Ctrl+Shift+V followed immediately by Ctrl+V, measures the actual
trusted chord gap and downloads untouched fast-result bytes. Gap>=1500ms is
INCONCLUSIVE/failed, never PASS or an automatic retry. The saved XML must contain
the plain first contribution and rich second contribution. Undo must change
the document; Redo must restore exact text/bold/italic projection. No particular
undo granularity across the rapid pair is assumed. The actual Redo download is
reopened in a fresh context and saved/checked again. Seven DOCX downloads and
bounded screenshots/report are retained; context cleanup is bounded to5s and
the parent's absolute deadline. SW/external HTTP/WebSockets are blocked.

Passive key/paste MIME, target/focus and performance/wall-clock observations are
installed before document input, capped to200 events of synthetic fixture data.
Per-stage/save times and actual focus witnesses are retained. Even an early
control failure snapshots the passive log alongside its PNG within the same
two-second/rest-budget failure-observation window. There is no observation or
other action between the two paste keyboard calls.

On macOS the actual locked input adapter maps Meta+ArrowUp/ArrowDown to document
boundaries; Meta+End is not assumed. `navigation-source.json` binds those adapter
bytes and the application lockfile. A pure extracted-decoder test verifies both
routes, without importing or controlling an editor. Windows/Linux retain
Control+Home/End. The original three OS control FAILs remain distinct from this
unexecuted QA delta; the range/readiness finding is not macOS-specific.

The XML oracle is deliberately fixture-specific: it checks direct bold/italic
runs for this ASCII fixture, exact text/paragraphs and absence of unexpected
inline controls, not arbitrary style inheritance or full DOCX fidelity. Root's
independent XML audit and visual review of actual outputs are still required.
Seventeen pure checker/pending-allocation/shortcut controls pass; they are not UI tests.

```
pnpm exec vitest run src/tekst/bewerken/plakintentie.test.ts src/tekst/bewerken/plakopties.test.ts src/klembord.test.ts src/klembord-schrijven.test.ts src/klembord-ipc.test.ts src/klembordBeelden.test.ts src/presentatie/klembord.test.ts src/presentatie/plakkenTekst.test.ts --configLoader runner
pnpm exec tsc --noEmit --pretty false
node --test qa/writer-433-production/oracle.check.mjs
```

No browser, system clipboard, native host, screen capture, build, package
download or CI was started by this author. Other-PC release ownership is intact.
Today's stop remains15:45CET: no automatic resume or further unassigned scope.

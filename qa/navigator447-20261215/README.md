# Navigator #447: import-only browser consumer, disabled

Product `f8687bf94a09c60413b452e642af52d51a36728a` is unchanged. No build,
browser, GUI, CI host, download or live allocation was started. The previous
source/fixture gap record remains immutable at `4b6ae738`; arbitrary Wheel /
viewport-point acceptance remains **NOTQUALIFIED**.

## Qualified fixture and public observations

`fixtures/three-headings.docx` has 27 synthetic paragraphs and three real
level-0 headings: NAV447 ALPHA, NAV447 BRAVO, NAV447 CHARLIE. Native
`YrsSession.headings("body")`, joined to actual native paragraphs, verifies
those names and levels; no heading array is injected into the lookup helper.
See `fixture-native-qualification.json` and `ui-fixture.json`.
The original 600/3,000-paragraph benchmark inputs still have zero actual
headings and are not used for the UI case.

The case uses the public View / Navigator button, then clicks a unique
heading label and presses Enter. The production Enter handler requests real
document focus; the case passively verifies the focused Writer input before
each body key. There is no DOM focus setter, editor hook or SDK model setter.
Current heading readback uses `.nav-rij.is-huidig`; `.is-gekozen` is retained
only as a separate observation and is never the current-heading oracle.

The limited sequence is: real BRAVO selection/Enter, original clean baseline,
one Q key in that heading, current-marker readback, Undo/Redo, document start
and end, Save, fresh isolated context reopen, and another Save/readback.
Non-Apple uses Control+Home/End; Apple uses the existing source-qualified
Command+Up/Down route. The source callback for arbitrary scrolling is
unchanged and is not accepted by this case. Automatic canvas glyph pixel/OCR
fidelity is also not claimed; original screenshots are retained for review.

Saved and reopened DOCX files are checked independently as OOXML: all 27
paragraph texts, the exact Q insertion in BRAVO only, and the same three
heading positions/levels. The oracle includes tabs/line breaks, inherited
outline styles and rejects unexpected blocks/deleted text/non-plain fields.
Undo/Redo checks the visible heading states; the final exact text oracle does
not claim a separate saved-body snapshot at every intermediate history step.

## Parent interface and authority

`consumer.mjs` exports only:

```js
await runNavigator447({
  browser, url, fixture: { path, sha256 }, output,
  budget: { workUntil, cleanupUntil }, // Existing parent's absolute epoch-ms clocks.
  allocation: {
    runNavigator447: false, // Default remains DISABLED; root supplies later authority.
    build: { cwd, outDir, receiptPath, source, tree },
  },
});
```

Only `/` or `/office/` on a loopback HTTP server is allowed. Use exactly the
same fixed fixture and 1400x1000 viewport for both routes. The output must be
a new leaf directory and must not overlap built output. Put it outside or in
an ignored directory of the allocated app checkout; source cleanliness is
still required. The parent owns the
browser, server and build. The consumer qualifies the actual allocation-app validator before loading it,
checks the exact source blobs, and joins the served entry response to the
frozen HTML hash. Read-only qualification runs in an owned, bounded Node child;
it does not create a browser or frontend controller. It creates no controller, browser process, build or nonce.

Work never receives a new clock; cleanup uses the parent's existing reserve.
The current scope's cleanup deadline is capped at 15 December 15:00 CET.
It retains an initial report before browser actions; HTTP/WS attempt ledgers,
focus/current/chosen/dirty milestones, screenshots, source/saved DOCX and
errors with stacks are retained. External HTTP and every WS attempt are
blocked and recorded. Both own contexts must close; the supplied parent
browser is never closed. Unresolved creation/cleanup is a failure, not a
successful zero-resource or native lifecycle result.

A real combined source containing #447, current full frontend receipt,
reviewed allocation, matching parent clocks and an available root-owned
browser are still needed. All UI steps, platform behavior and cleanup on a
real browser remain **NOTRUN**. No whole-app performance result follows from
this case. #447 remains outside the frozen #443/#444 round until root intake.

## Preparation checks only

```powershell
node qa/navigator447-20261215/check-preparation.mjs
node qa/navigator447-20261215/checks.mjs
```

The first checks 19 exact source files and the actual native fixture headings
against the current production edit-WASM. The second runs pure request,
default-disabled, OOXML and source guards. It invokes no enabled browser case.
A PASS from either command is not browser/native acceptance.

The updated user stop supersedes 15:20: wind down from 14:40 CET, retain/push/cleanup by 14:50, all own work stopped before 15:00; no automatic continuation.


## Narrow review closure: R447-1 and R447-2

Review `3e7bb5ba5659cedf941ac1b10f83828e3cf4cae7`, receipt SHA256
`ff8c6306355fd70c5f2fae4f129d884e66d87814c76afbef5ae88a6e16d50eb9`,
identified the unqualified static sibling import and unbounded pre-UI work.
The original review and a063 consumer remain unchanged in Git history.

The static validator import has been removed. The actual helper selected from
`allocation.build.cwd/scripts/writer-proefbuild.mjs` is checked against the
reviewed canonical Git source, then copied verbatim to a new, owned proof path.
Only CRLF-to-LF is used for the canonical source comparison; the executed raw
bytes and raw SHA are preserved, so the existing receipt-builder raw-byte
check still applies on Windows. The separate worker source and its immutable
job bytes are also hash-qualified before use. Unique snapshot paths avoid
borrowing an unrelated sibling or an earlier ESM cache entry. The child checks
those hashes again before importing the actual helper snapshot.

Output preparation, source reads/snapshots and retention now use the original
work deadline. The owned qualification Node process has a hard timeout from
that same `workUntil`. Inside that child only, synchronous command calls get a
remaining-deadline timeout with a 100 ms drain margin; canonical validator
bytes and checks are not edited. All Git source reads run in that envelope.
First failures, child stdout/stderr, PID, signal/exit and original deadline are
retained. A timed-out verifier is a failure before any browser context. Final
retention uses the existing cleanup reserve, not a reset work clock. A unique
`final-report.json` retains the terminal/first-failure state separately from
progress writes; preserve the whole output directory.

Overall parent-process/host supervision remains required for inherently
in-flight OS operations. These tests are not a hard-real-time OS guarantee.
The async waiting control settled at about 1.25 s for a 1.2 s work budget,
including process termination/drain, inside its original cleanup window.
No actual filesystem stall is claimed.

Additional preparation-only command:

```powershell
node qa/navigator447-20261215/check-closure.mjs
```

Eight controls cover the real canonical verifier rejecting missing output,
unrelated fake sibling isolation, changed selected helper, changed worker,
canonical async-FS wait termination, canonical synchronous-command timeout,
expired-clock refusal, and byte preservation of all seven reviewed UI
functions plus the main key/save sequence. FS/Git waits are controlled models
inside owned Node children; no real browser is created and no process-wide
hooks are installed in the caller. Original 22 guards remain green.
`closure-result.json` retains the tested consumer/worker hashes and model
limits; its referenced ignored directory retains the complete raw outputs.

This closure is submitted for the same peer's delta review. It grants no
browser/build/host execution authority and changes no product or main files.


## Portal-focuscorrectie na R2 (voorbereiding, niet uitgevoerd)

Run 49538193780 blokkeert op alle drie platforms vóór tekstbewerking in de oude bodyfocusvoorwaarde. SDK 0.5.1 rendert de echte Writer-textarea via `createPortal(Nr, document.body)`; de oude verplichte `.office-tekst`-ancestor kan daarom niet kloppen. De werkelijke productieadapters zijn als pure teksttransforms toegepast op de vastgezette SDK-bron; textarea en bodyportal blijven behouden. Bron- en rawproofhashes staan in `portal-source-qualification.json` en `portal-focus-result.json`. De laatste oorspronkelijke milestone ligt vóór Enter: post-Enter focus of een productfout is daarmee niet bewezen.

De nieuwe gedeelde read-only observer kwalificeert uitsluitend deze verse één-documentcontext: één zichtbare Writer met canvas, één Navigator, exact één geselecteerd document met de huidige naam, exact één aangesloten textarea onder hetzelfde `document.body`, dezelfde `data-testid`, body-story, toegankelijke naam en schrijfbaarheid, én dat element als echte `document.activeElement`. Duplicaten, verkeerde eigenaar/naam/story, verborgen/readonly input, modals of ontbrekende canvas weigeren. Geen DOMfocussetter of model/API-injectie. Zowel kiezen als alle latere bodykeys gebruiken dezelfde observer; raw focusvelden worden behouden. Een portal is geen algemene app-eigenaarschapsverklaring buiten deze begrensde context.

`node qa/navigator447-20261215/check-portal-focus.mjs`: 30 pure controles, inclusief 25 negatieve groepen en de werkelijke productieadapters. De bestaande 22 request/XML/broncontroles slagen. Geen browser gestart. Alle edit/UndoRedo/documentnavigatie/Save/freshcontext-OOXML-criteria en oorspronkelijke klok blijven gehandhaafd. Oude QA- en reviewreceipts blijven historische bytes; de actuele `index.json` is de nieuwe bestandsfreeze. Geen uitvoeringsvrijgave; integratiechat laat de exacte delta onafhankelijk beoordelen en verdeelt eventuele verse uitvoering.


## Exacte tabbestandsnaam bij gewijzigde inhoud (voorbereiding)

De bewaarde R3 Linux/macOS-proeven bereiken Enter, huidige BRAVO en echte Q-invoer: `QNAV447 BRAVO` staat in Navigator. In de daarna bewaarde toestand blijft het echte invoerveld actief; de oude whole-tab-tekstvergelijking weigert omdat de bron een afzonderlijke toegankelijkheidsmelding “unsaved changes” toevoegt. Undo, opslaan en fresh-reopen zijn nog niet bereikt. Deze oude FAILs blijven behouden; de expliciete rawvelden staan in `dirty-tab-source-qualification.json`.

`TabBalk.tsx` bindt de daadwerkelijke naam via `titel(tabblad)` aan precies één directe `span.office-tabnaam`; de dirtymelding staat in een afzonderlijke sibling. V2 gebruikt alleen die zichtbare unieke naamspan met exacte tekst, zonder suffixstrippen of alternatieve naamfallback. Raw tabtekst en dirtyklasse blijven apart behouden. Het oorspronkelijke verbod op een dirty beginbaseline en alle negen getoetste downstreamfuncties zijn bytegelijk aan d711. Verkeerde naam ondanks matching rawtekst, ontbrekende/dubbele/verborgen/andersoortige naamspan en een suffix in de naamspan blijven weigeren. Een dirtytab-positief test uitsluitend de gescheiden bronvelden.

De actuele observer/sourcechecks: 38 PASS; bestaande request/XML/bronchecks: 22 PASS. Dit zijn pure bron-/synthetische controles, geen nieuwe browserproef. Requests blijven uit; vandaag geen nieuwe host. De integratiechat laat de opvolgfreeze reviewen. De oorspronkelijke datumklok blijft hard en geeft geen automatische hervatting op een latere dag.


## Actuele runtimehervatting18december

De eerdere datum-/reviewpassages zijn historische voorbereiding. Actuele datumdelta en bewijs: `docs/tests/navigator447-runtime-20261218/`. Functionele c65/c65review en9b5SSR blijven behouden. Parent bindt exactAPP747f/treec7bc, kiest absolute work/cleanupklokken en roept dezelfde `runNavigator447`-interface aan. Harde stop18dec15:30CET, afbouw15:10, bewijs/cleanup15:20. Consumer én kwalificatieworker delen diezelfde bovengrens; default blijft DISABLED, geen automatische herstart. Rootreview/hostallocation staan apart.447 en448 moeten afzonderlijk kunnen eindigen zonder elkaars uitvoering over te slaan.

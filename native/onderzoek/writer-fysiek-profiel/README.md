# Normale fysieke invoer- en selectieroute

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature,
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of versoepeling van guards. Zelfde binary en vier runtimebundels
als de expliciete residentroute in c582a5f4, via hashes gecontroleerd.

1110fysieke ASCII-tekens via xdotool, oorspronkelijke normale UI-route. Doorsturende
waarnemer om drie bestaande sessiemethoden en Worker.postMessage; oorspronkelijke
berichtobjecten/transferargumenten ongewijzigd. Geen volledige bron-/framelezing
per toets of periodieke renderpoll door de waarnemer; geen ScriptProfiler of
workerbreakpoints. Bestaande functionele eindcontrole leest wel document/frame.
Alle methodedescriptoren exact hersteld, eigen workerluisteraars verwijderd,
bron/selectie/versie bij herstel exact gelijk.

Tijdens invoervenster66applyUpdate-berichten,65fontRequirements, één save,
één sync, één buildPages en één bericht zonder type. Geen applyInput/applyDelete.
65applyLocalUpdate-calls,66setSelection,86paragraphSpans. Waargenomen omhullende
hosttijdsommen respectievelijk176/326/747ms; maxima7/13/18ms. Geen exclusieve
CPUtijd: nesting, klokafronding, planning en waarnemeroverhead inbegrepen.
Fontvragen65antwoorden, waargenomen hostrondreizen154–1750ms; sync2920ms,
save3268ms. Geen tijdvergelijking over host- en workerklokken.

Meetstart tot render-eindcontrole12590ms; wandtijd12778ms, laatste keyup tot
broncontrole152ms en tot frame-eindcontrole5162ms. Enige waargenomen frameantwoord
in dit venster is de sync, op12216ms na meetstart. Dit zijn meetvenstergrenzen
met protocol-/plannings-/poll-/RAF-kosten, geen precieze scherm- of per-toetslatency.
Keyup1136is niet gelijk aan1110tekens: bron/eindexport bevestigen tekens apart.
De acht selectiestappen:8setSelection-calls, omhullende som circa5ms/max1ms,
geen workerverzoeken. Totale selectie-wandmeting1109ms omvat ook fysieke
zending en planning; dit bewijst geen1109ms applicatievertraging.

Expliciete oorspronkelijke renderer-callback in eerdere proef gaf wel
applyInput26/apply_input. Deze proef toont dat normale fysieke invoer een
andere route neemt; niet waarom de routering de residentroute overslaat of
terugvalt, geen prestatieratio met die zwaar geobserveerde referentie.
Mainthread-spans/setters en workerfont-/syncwachten zijn afzonderlijk zichtbaar;
geen volledige verklaring van alle vertraging of interne Rustfuncties.

Functioneel:1110bronexacte tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27grepen. RGB-documentvak
pixelgelijk aan U en eindbeeld handmatig bekeken. Statusbalk2characters bij
8bronposities blijft fout; geen volledige GUI-gelijkheid of65pagina-acceptatie.
Alle132oude binaries, standaarddist529byte/mode/mtime, SDK/productbron en
vendorkern exact behouden. Alleen eigen tijdelijke desktop/fixturekopie.

249modeltests bij f98dc0a5 groen, deze ronde niet herhaald: geen modelwijziging.
Ook31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite/
TypeScript/builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen snelheidsverbetering, duur-/IME-/paint-/FPS- of productacceptatie bewezen.
Ernstige Writer-lag/selectieteller blijven open; geen issue/migratiegebied gesloten.

```sh
python3 native/onderzoek/writer-fysiek-profiel/controleren.py .local/integratiecontrole/native-fysiek-profiel
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-fysiek-profiel.json).
Volledige nieuwe scripts, events, rapport en beelden in gehasht bronnenarchief;
geen standalone bouwomgeving. Lokale gehashte binary/SDK blijven nodig.
Volgende stap: oorspronkelijke invoerroutering live begrenzen rond fysieke
beforeinput en renderer-callback, vaststellen welke voorwaarde/terugval de
applyInput-route verhindert; guards of cachetoelating niet versoepelen.

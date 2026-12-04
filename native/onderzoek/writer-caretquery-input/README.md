# Caretquery na directe invoer

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature,
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of versoepeling van guards. Ongewijzigde selectiehelper85225974.

Bij request26/applyInput één oorspronkelijke resident_caret_snapshot_json-call
zonder argumenten doorgegeven, op dezelfde managed eigenaar/pointer. Oorspronkelijke
return exact aan caretveld in oorspronkelijke workerreply: frameEpoch17,
caretRect pageIndex64/pageId65, x427.274/y124.043/height15. Oorspronkelijk
rendererresultaat frameEpoch17 bij aanvraag expectedFrameEpoch15. Bestaande
pending/reply en rendererroute behouden; geen eigen vervangende framecommit.
Aanvraagobject na query exact hetzelfde als vóór query; id/type/text/selectie
passen bij oorspronkelijke hostaanvraag. Volledige bron en versievector vóór/na
query exact aan apply_input-einde. Model blijft onbekend/generatie14, geen lease
of impliciet herstel. Opgenomen eigen source/getterwaarnemingen roepen deze
caretmethode niet aan. Native en hostdescriptoren hersteld.

Drie caretbronpunten (facade, oorspronkelijke query, replyveld) uniek en
byte-/UTF16-offsets gecontroleerd in gehashte worker. Geen afzonderlijke live
callsite-breakpoints: geen live bewijs dat precies die queryplaats is geraakt.
Geen onafhankelijke koppeling pageId/pageIndex aan gedecodeerde framepagina,
paginagrenzen, glyphpad, schermcaret of paint. De oorspronkelijke worker heeft
zelf guards, maar dat is geen onafhankelijke geometrische acceptatie.
SelectionCursor:null, paintCaret:false/caretSynchronized:false blijven gelden.
De drie selectiequeries uit voorgaande proef opnieuw groen; model blijft onbekend,
volgende expliciete sync28-setter geeft pas een nieuwe beperkte lease71.
Alle zeven leases ongeldig na stop, geen generieke mutatordekking gecertificeerd.

Onafhankelijke controle groen: oorspronkelijke pending/reply/updatebytes/frame-
resultaat behouden; bronketens en unieke bronpool volledig gehasht; eigen y
bronexact verwijderd en volledige storySegments hersteld.1110fysieke ASCII-tekens,
Undo/Redo, acht selectieposities,128XML-exacte tabellen, styles/settings,
proefkopie en27grepen getoetst. RGB-documentuitsnede pixelgelijk aan U en eindbeeld
handmatig bekeken. Statusbalk2characters bij8bronposities blijft fout; geen
volledige GUI-gelijkheid. Alle132oude binaries, standaarddist529byte/mode/mtime,
SDK/productbron en vendorkern exact behouden. Alleen eigen tijdelijke desktop.

249modeltests zijn bij f98dc0a5 groen, deze ronde niet herhaald: geen modelwijziging.
Ook31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite/
TypeScript/builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen snelheid-/duur-/IME-/paint-/FPS- of volledige65pagina-acceptatie.
certified:false; ernstige Writer-lag/selectieteller open. Geen issue/migratiegebied
gesloten of productpromotie.

```sh
python3 native/onderzoek/writer-caretquery-input/controleren.py .local/integratiecontrole/native-caretquery-input
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-caretquery-input.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-caretquery-input-opname.json.gz).
Opname eenmaal opgeslagen, lokaal en archief via relatieve link; bestaande
referenties/opnamen behouden. Gehashte lokale binary/worker blijven nodig,
geen zelfstandige bouwomgeving. Volgende stap: oorspronkelijke queryplaats live
binden aan de gedecodeerde framepagina en caretgeometrie, zonder impliciet
selectieherstel of producttoelating.

# Oorspronkelijke caretquery en framepagina

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature,
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of versoepeling van guards. Ongewijzigde selectiehelper85225974.

Twee autoContinue-meetpunten exact op de oorspronkelijke workerbron vóór de
residentCaretSnapshot-query en na de oorspronkelijke caretguards. De debugger
bevestigt de exacte regel/UTF16-kolom; bronpunten uniek in gehashte worker.
Request26/applyInput, dezelfde oorspronkelijke facade, hetzelfde aanvraagobject
en hetzelfde gedecodeerde frame vóór/na. Precies één doorgegeven managed
resident_caret_snapshot_json-call valt binnen deze context, met dezelfde
managed eigenaar/pointer, nul argumenten en normale oorspronkelijke return.

Caretqueryreturn, live queryresultaat en oorspronkelijk hostreply-caretveld
zijn exact gelijk: frameEpoch17, pageIndex64/pageId65,
x427.274/y124.043/height15. Oorspronkelijk rendererresultaat epoch17 bij
expectedFrameEpoch15. Array-index64 binnen65gedecodeerde pagina’s, pageId65
exact aan die pagina. Paginabreedte816/hoogte1056; caretcoördinaten/hoogte eindig,
positieve hoogte en binnen pagina én contentBounds x75.6/y60.467,
width664.8/height938.867. Dit zijn onafhankelijke numerieke grenscontroles;
geen bewijs van de juiste glyphpositie of schermcaret/paint.
Volle bron en versievector vóór/na query exact aan apply_input-einde;
selectiemodel vóór/na onbekend/generatie14, geen lease of impliciet herstel.
Live meetpunten verwijderen vóór verdere geschiedenisproef, descriptors herstellen.

Oorspronkelijke pending/reply/updatebytes/frameverwerking behouden; drie
selectiequeries opnieuw groen, expliciete sync28-setter geeft pas nieuwe
beperkte lease71. Alle zeven leases ongeldig na stop. SelectionCursor:null,
paintCaret:false/caretSynchronized:false. Geen volledige framecommit-/font-/
glyph-/paintacceptatie of producttoelating; selectiequery-callsites niet afzonderlijk
live toegewezen. Unieke renderer-invoercallback expliciet met y aangeroepen;
geen automatische fysieke routekeuze bewezen, geen snelheidsverbetering gemeten.

Eigen y bronexact verwijderd, volledige storySegments hersteld;1110fysieke
ASCII-tekens, Undo/Redo, acht selectieposities,128XML-exacte tabellen,
styles/settings, proefkopie en27grepen getoetst. RGB-documentuitsnede pixelgelijk
aan U, eindbeeld handmatig bekeken. Statusbalk2characters bij8bronposities blijft
fout, geen volledige GUI-gelijkheid. Alle132oude binaries, standaarddist529byte/
mode/mtime, SDK/productbron en vendorkern exact behouden. Alleen eigen tijdelijke
desktop, gebruikersdocumenten ongemoeid.

249modeltests bij f98dc0a5 groen, deze ronde niet herhaald: geen modelwijziging.
Ook31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite/
TypeScript/builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen snelheid-/duur-/IME-/paint-/FPS- of volledige65pagina-acceptatie.
certified:false; ernstige Writer-lag/selectieteller open, geen issue/migratiegebied
gesloten of productpromotie.

```sh
python3 native/onderzoek/writer-caretpagina-input/controleren.py .local/integratiecontrole/native-caretpagina-input
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-caretpagina-input.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-caretpagina-input-opname.json.gz).
Opname eenmaal opgeslagen, lokaal/archief via relatieve link; bestaande
referenties/opnamen behouden. Gehashte lokale binary/worker blijven nodig,
geen zelfstandige bouwomgeving. Volgende stap: normale fysieke invoer- en
selectieroute profileren en vergelijken met deze expliciete residentroute;
concrete vertragingsbron bepalen vóór productwijziging. Open context-/glyph-/
paintassen blijven gelden, geen cachetoelating versoepelen.

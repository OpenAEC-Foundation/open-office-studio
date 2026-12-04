# Selectiequery na directe invoer

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature,
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of versoepeling van guards. Ongewijzigde selectiehelper85225974.

Na request26/applyInput en oorspronkelijke apply_input gaan native selectie en
hostantwoord van70 naar71. Drie doorgegeven managed selection-calls geregistreerd:
zelfde eigenaar/pointer, dispatchrequest-id26/type/text/selectie, nul argumenten,
normale oorspronkelijke return. Alle drie JSON-antwoorden exact aan de selectie
in oorspronkelijke hostreply, volledige bron én versievector voor/na query exact
aan mutatoreinde. Selectiemodel vóór/na iedere query exact onbekend/generatie14,
geen lease, geen impliciet herstel. Getter wordt alleen doorgegeven; eigen
voor/nametingen gebruiken een eerder opgeslagen getter en tellen niet mee.

De vier oorspronkelijke bronpunten (facadegetter, invoercontrole, antwoordquery,
antwoordveld) uniek en byte-/UTF16-offsets gecontroleerd in gehashte worker.
Geen afzonderlijke live callsite-breakpoints: de drie calls zijn niet individueel
aan die bronpunten toegewezen. Request-id uit bestaande dispatchwaarnemer;
geen extra onafhankelijke aanvraagobject-identiteitscontrole rond iedere query.
Geen geometrisch caret-/residentCaretSnapshot-/SelectionCursor-/framecommit-
certificaat. Query is waarneming, geen bewijs dat selectielease actueel is.
Volgende expliciete sync28-setter geeft pas een nieuwe beperkte lease71;
oude tokens blijven ongeldig en observerstop trekt alle zeven leases in.

Onafhankelijke controle groen: oorspronkelijke pending/reply/updatebytes/frame-
resultaat behouden; bronketens en unieke bronpool volledig gehasht; eigen y
bronexact verwijderd en volledige storySegments hersteld.1110fysieke ASCII-tekens,
Undo/Redo, acht selectieposities,128XML-exacte tabellen, styles/settings,
proefkopie en27grepen getoetst. RGB-documentuitsnede pixelgelijk aan U en eindbeeld
handmatig bekeken. Statusbalk2characters bij8bronposities blijft fout; geen
volledige GUI-gelijkheid. Alle132oude binaries, standaarddist529byte/mode/mtime,
SDK/productbron en vendorkern exact behouden. Alleen eigen tijdelijke desktop.

249modeltests zijn bij voorgaande stap f98dc0a5 groen, deze ronde niet herhaald:
geen modelwijziging. Ook31protocoltests,14broncontracten/8herhalingen, volledige
frontend-/Rust-suite/TypeScript/builds/platforms/edities/schema’s/installers/
release/CI niet herhaald. Geen snelheid-/duur-/IME-/paint-/FPS- of volledige
65pagina-acceptatie. certified:false; ernstige Writer-lag/selectieteller open.
Geen issue/migratiegebied gesloten of productpromotie.

```sh
python3 native/onderzoek/writer-selectiequery-input/controleren.py .local/integratiecontrole/native-selectiequery-input
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-selectiequery-input.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-selectiequery-input-opname.json.gz).
Opname eenmaal opgeslagen, lokaal en archief via relatieve link; bestaande
referenties/opnamen behouden. Gehashte lokale binary/worker blijven nodig,
geen zelfstandige bouwomgeving. Volgende stap: residentCaretSnapshot na invoer
met frame-epoch en oorspronkelijke reply binden; geometrie en live callsites
apart bewijzen, zonder impliciet selectieherstel.

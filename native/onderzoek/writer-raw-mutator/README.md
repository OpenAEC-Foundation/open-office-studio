# Raw-layoutlease vóór een echte bronmutator intrekken

Eén eigen native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-proef,
bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build of gewijzigde SDK-toelating.

De eerdere gecontroleerde fontwaarneming/herstel, echte query21 en sync/layout22
worden opnieuw uitgevoerd. De fontlease blijft actueel; de afzonderlijke nieuwe
raw-observer heeft bij het producer-eindpunt een beperkte layoutlease. De oude
raw-observer is gestopt en zijn lease blijft ongeldig.

Een punt bij de oorspronkelijke Ac-workerdispatch legt daarna het echte
requestobject vast. De opgeloste positie ligt in het gecontroleerde eerste
instructievenster van de gehashte oorspronkelijke functie. Bij de fysieke
markerverwijdering is het pad **applyDelete23 → managed apply_delete**.
Dezelfde managed this-eigenaar/pointer heeft vóór de call een actuele eigen
raw-layoutlease. De eigen observer wordt vóór de oorspronkelijke native call
conservatief gestopt: lease bij de call en na terugkeer ongeldig. De managed
methode retourneert normaal. Volledige bronbytes vóór/na de call verschillen;
vóór de call bytegelijk aan de bron na load22, na de call bytegelijk aan de
native eindexport. Fontlease bij deze bronmutatie onveranderd actueel.

Dit sluit het vorige observergat uitsluitend voor deze geobserveerde route.
De oorspronkelijke methodetekst komt exact uit de workerbron; actualLocation,
request-id/type, bron-/vectorbytes en descriptorherstel zijn gecontroleerd.
Er zijn watchers voor andere beschikbare apply_*-methoden voorbereid, maar die
routes zijn niet functioneel bewezen. Geen generieke mutator- of Undo/Redo-
intrekkingsdekking geclaimd. Stop is conservatieve intrekking; automatische
vernieuwing van een raw-lease na deze mutatie is nog niet getoetst.

Functioneel:1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27eigen grepen behouden.
RGB-documentuitsnede exact aan U; eindbeeld handmatig bekeken. Statusbalk2tekens/
0woorden bij8bronposities blijft onjuist.208modeltests opnieuw groen. Geen
volledige GUI-/65pagina-/IME-/glyph-/tussenfeedback-/paint-/FPS-, snelheid-/duur-
of platformacceptatie.31protocoltests,14broncontracten/8herhalingen, volledige
frontend-/Rust-suite, TypeScript, builds/edities/schema’s/installers/release/CI
niet herhaald. Echte native fouten, overige contextassen en payload/framecommit
blijven open; certified:false en oorspronkelijke productguards ongewijzigd.

Wegens lage vrije schijfruimte is de nieuwe gzip-opname één keer opgeslagen als
[afzonderlijk bewijsbestand](../../../docs/tests/2026-12-04-writer-native-raw-mutator-opname.json.gz).
Het lokale proefpad verwijst daar relatief naar. Het kleinere bronnenarchief
bevat diezelfde relatieve link, bronnen/fixtures/beelden/logs en een manifest;
de opname zelf staat apart en heeft een eigen gecontroleerde SHA. Geen oudere
opname of referentie gewijzigd. Bij uitpakken vanuit de repositoryroot blijft
de link binnen de repository naar het afzonderlijke bestand wijzen.

```sh
python3 native/onderzoek/writer-raw-mutator/controleren.py .local/integratiecontrole/native-raw-mutator
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-raw-mutator.json).
De checker vereist lokale gehashte binary/worker en eerdere bronreferenties;
het bronnenarchief plus de opname vormen geen zelfstandige bouwomgeving.
Volgende stap: input/applyUpdate/Undo/Redo en vernieuwing na een echte mutatie
langs hun eigen grenzen toetsen. Ernstige Writer-lag/selectieteller blijven open.

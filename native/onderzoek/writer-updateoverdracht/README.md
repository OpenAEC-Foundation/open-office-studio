# Replybytes naar oorspronkelijke hostupdate

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature,
op bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build, gewijzigde SDK of versoepelde toelating.

De proef zoekt de oorspronkelijke insert-callback in de bestaande React-hooks.
De exacte functiebron komt eenmaal voor in de gehashte rendererbundel. Deze
callback wordt rechtstreeks met één eigen y aangeroepen. Dit is een expliciete
testaanroep, geen bewijs dat fysieke toetsen deze route automatisch kiezen.
De oorspronkelijke renderer verzorgt de aanvraag, updateverwerking en weergave;
de proef maakt geen eigen applyInput-request of alternatieve framecommit.

Werkelijke request26: applyInput → managed apply_input, dezelfde managed eigenaar
als de voorgaande volledige load/layout. Hostselectie exact gelijk aan de
requestselectie, oorspronkelijke pending/reply behouden. Frameantwoord2230159bytes,
één update28bytes met SHA, expectedFrameEpoch15, rendererresultaatframeEpoch17.
Hosttekst exact één y langer, caret in dezelfde alinea van70 naar71.
CaretSynchronized:false, paintCaret:false en geen selectionCursor in deze proef.
De oorspronkelijke host-applyLocalUpdate-call wordt afzonderlijk doorsturend
geobserveerd, met behoud van this/argumenten/retourpad. Exact één call, dezelfde
hosteigenaar en request/reply26. Alle28argumentbytes zijn volledig bewaard en
onafhankelijk gehasht, exact aan de originele replyhash. Volle hostbron/vector
vóór en ná call bytegelijk aan de bijbehorende native apply_input-opname.
Selectie vóór exact aan aanvraag/hostbegin, selectie na exact aan workerantwoord/
hosteinde (70→71). Originele functiebron staat in de gehashte mainbundel;
descriptor exact hersteld. Geen andere oorspronkelijke updatecall gezien binnen
deze expliciete callback. Geen apart framecommit-, paint- of glyphcertificaat.
Geen selectionCursor in deze proef: de resolveSelection/setSelection-tak en
grensoverschrijdende selectieoverdracht hiermee niet bewezen.

Vier verse raw-observerscopes rond fysieke delete23, directe input26, fysieke
Undo29 en Redo34. Die laatste twee lopen via applyUpdate/apply_update_with_inference.
Iedere eigen lease vooraf actueel, vóór de oorspronkelijke native mutatie
conservatief ingetrokken en nadien ongeldig. Oude tokens herleven niet. Lokale
reset/layouttellers0→1/1 zijn geen globale native generatie. Native bron na elke
fase bytegelijk aan de volgende volledige load; eindbron exact aan eindexport.
Fontlease actueel; alle tijdelijke descriptors en waarnemers hersteld.

Eigen y na observerstop bronexact verwijderd. Daarna1110fysieke ASCII-tekens,
bronexacte Undo/Redo, acht selectieposities,128XML-exacte tabellen, styles/settings,
proefkopie en27grepen behouden. RGB-documentuitsnede pixelgelijk aan U; eindbeeld
handmatig bekeken. Statusbalk toont1character bij8bronposities en blijft onjuist.
De hele GUI is niet pixelgelijk verklaard.208modeltests opnieuw groen.
31protocoltests,14broncontracten/8herhalingen, volledige frontend-/Rust-suite,
TypeScript, builds/platforms/edities/schema’s/installers/release/CI niet herhaald.
Geen volledige GUI-/65pagina-/IME-/glyph-/tussenfeedback-/paint-/FPS-, snelheid-
of duuracceptatie; ernstige Writer-lag/selectieteller blijven open.

Alle8unieke bron/vectorblokken (15089428bytes) worden eenmaal perSHA bewaard,
onafhankelijk gedecodeerd/gehasht; verwijzingen op lengte/SHA getoetst. De volledige
unieke bytes staan in de aparte gzip-opname. Het lokale pad en bronnenarchief
gebruiken een relatieve link; bestaande opnamen/referenties ongemoeid.
Alle132oude binaries, standaarddist529byte/mode/mtime, SDK/productbron en vendorkern
exact behouden. Geen nieuwe bouw onder4GiBvloer of cache-/referentieopruiming.

```sh
python3 native/onderzoek/writer-updateoverdracht/controleren.py .local/integratiecontrole/native-updateoverdracht
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-updateoverdracht.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-updateoverdracht-opname.json.gz).
Lokale gehashte binary/worker en eerdere bronreferenties blijven nodig; het
bewijs is geen zelfstandige bouwomgeving. Volgende stap: de selectionCursor-tak bij een alineagrens met oorspronkelijke
resolveSelection/setSelection-overdracht toetsen. Native fouten, brede geschiedenis-/laad-/herstelraces, overige contextassen
blijven open; certified:false. Geen productpromotie of issue/migratiegebied gesloten.

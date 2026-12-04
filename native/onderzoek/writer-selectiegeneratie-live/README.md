# Selectiegeneratie live bij managed aanroepen

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature
op bestaande U-kern/private binary/oorspronkelijke worker. Het ongewijzigde
selectiemodel uit85225974 wordt in de echte worker geladen, met SHA en exacte
helperbron gecontroleerd. Dezelfde managed eigenaar/pointer als font-/raw-proef.
Geen productwijziging, nieuwe build of gewijzigde SDK-toelating.

De helper staat vóór oorspronkelijke set_selection en geobserveerde load/apply-
mutators. This, argumenten, oorspronkelijke aanvraagobjecten en retour-/foutpad
worden normaal doorgegeven. Setterticket ontvangt hetzelfde echte request, de
vijf oorspronkelijke argumenten, echte undefined-return en originele managed
getter-JSON.10setters gezien:3vroege calls zonder bruikbare dispatchbinding houden
model onbekend;7gebonden calls geven beperkt een lease (delete23, sync25/28/30/
33/35/38). Geen gereconstrueerde eigenaar of aanvraagobjecten voor deze live calls.

Elke setter trekt oude selectielease vóór de native call in. Alleen normale
voltooiing met passende aanvraag/payload/argumenten/getter geeft een nieuwe lease.
Geobserveerde mutaties trekken vóór uitvoering in en blijven na voltooiing onbekend,
ook bij dezelfde selectie of bron. Geldige setter herstelt uitsluitend de eigen
selectiecontext. Warmupcalls en eerste load zonder betrouwbare requestbinding
worden als onbekend gemeld, niet positief geaccepteerd. Geen ontbrekende-hookdetector
of volledige native mutatordekking. Directe applyInput-settercontext is in deze
live ronde niet uitgevoerd; die modeltak is alleen unitgetoetst.

Setter28 herstelt69→70 naar70→70 op de echte syncsnapshot, terwijl oude raw-lease
ongeldig blijft. Setter25 verandert70→70 naar69→70 met raw-lease vóór/na geldig:
selectielease is een aparte as, geen vervanging van raw/fontgeneraties. Load30 trekt
de selectielease van28 in; setter30 bevestigt70→70 met een nieuwe selectielease.
Geen oude token herleeft.7uitgegeven leases; vóór stop laatste actueel, na stop
alle7ongeldig. Modelgeneraties0→25→26 zijn observernummers, geen Rustcounter.
Alle tijdelijke managed descriptors hersteld; helperstop verandert native staat niet.
certified:false blijft gelden; geen productgebruik of actuele host/worker-/frame-
equivalentie gecertificeerd. Geen nieuwe live foutinjectie of native overlaptest;
de41contractgevallen dekken die modelafwijzingen afzonderlijk.

Echte Worker.postMessage/workerrequest/zelfde managed updateargument36bytes exact;
oorspronkelijke transferlijst, buffer daarna detached. Geen pending-/replybewijs
voor directe invalidate of selectieobject meegestuurd (genormaliseerd null).
Hostgetter én encode/resolve tijdens verzending69→70, na operatie70→70; worker
vóór/na inference26 en losse load28 nog69→70, daarna setter28. Documentversie/vector
bij hostsend en hosteindpunt gelijk. Geen gelijktijdigheid tussen procesklokken
geclaimd. Vier verse raw-scopes, oude rawtokens ongeldig;9unieke native bron/vector-
blokken15089497bytes behouden/gehasht, bronketens exact aan volgende load/eindexport;
fontlease actueel.

Undo na observerstop herstelt oorspronkelijke tekst en gehele storySegments-
structuur. Daarna1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27grepen behouden.
RGB-documentuitsnede pixelgelijk aan U; eindbeeld handmatig bekeken. Statusbalk
2characters bij8bronposities blijft fout; geen volledige GUI-gelijkheid.
249modeltests opnieuw groen.31protocoltests,14broncontracten/8herhalingen,
volledige frontend-/Rust-suite/TypeScript/builds/platforms/edities/schema’s/
installers/release/CI niet herhaald. Geen snelheid-/duur-/IME-/glyph-/paint-/FPS-
of volledige65pagina-acceptatie. Alle132oude binaries, standaarddist529byte/mode/
mtime, SDK/productbron en vendorkern behouden; geen bouw onder4GiBvloer of
cache-/referentieopruiming.

```sh
python3 native/onderzoek/writer-selectiegeneratie-live/controleren.py .local/integratiecontrole/native-selectiegeneratie-live
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-selectiegeneratie-live.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-selectiegeneratie-live-opname.json.gz).
Opname apart/eenmaal opgeslagen; lokaal pad/bronnenarchief gebruiken relatieve link.
Eerdere referenties/opnamen ongemoeid. Lokale gehashte binary/worker blijven nodig;
geen zelfstandige bouwomgeving. Volgende stap: helper bij echte applyInput/
apply_input-route toetsen, inclusief settercontext en intrekking vóór mutatie.
Geen productpromotie of issue/migratiegebied gesloten; ernstige Writer-lag/selectie-
teller, native fouten, overige contextassen/framecommit blijven open; certified:false.

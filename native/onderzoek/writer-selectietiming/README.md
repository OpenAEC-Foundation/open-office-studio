# Selectie rond update-inference

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of gewijzigde SDK-toelating. Expliciete oorspronkelijke setSelection
vormt bereik69→70 in dezelfde alinea zonder tekst/storySegments-wijziging; fysieke
y vervangt één teken via invalidate/applyUpdate26/apply_update_with_inference.
Geen fysieke route voor maken van de selectie bewezen.

Hostselectie gelezen via gewone getter én oorspronkelijke encodeSelection/
resolveSelection (encoded_selection/resolve_encoded_selection). Exacte methode-
bronnen in gehashte mainbundel, cursors volledig bewaard/gehasht. Elke hostmeting
laat documentversie, statevector en gewone getter binnen die meting ongewijzigd.
Managed workerselectie rechtstreeks via oorspronkelijke owner.selection vóór/na
native methode gelezen; getterbron in gehashte worker, zelfde eigenaar/pointer.
Dit is API-/managed bewijs, geen lineair-geheugencontrole vóór een Rustread.

| Afgebakend punt | Hostgetter | Host encode/resolve | Managed workerselectie |
| --- | --- | --- | --- |
| Vóór hostbewerking | 69→70 | 69→70 | Niet op hetzelfde moment gelezen |
| Tijdens echte verzending | 69→70 | 69→70 | Niet op hetzelfde moment gelezen |
| Direct na hostsend | 69→70 | 69→70 | Niet op hetzelfde moment gelezen |
| Na hostbewerking | 70→70 | 70→70 | Niet op hetzelfde moment gelezen |
| Vóór/na inference26 | Niet op hetzelfde moment gelezen | Niet op hetzelfde moment gelezen | 69→70 → 69→70 |
| Vóór/na losse load28 | Niet op hetzelfde moment gelezen | Niet op hetzelfde moment gelezen | 69→70 → 69→70 |
| Vóór volgende Undo31 | Niet op hetzelfde moment gelezen | Niet op hetzelfde moment gelezen | 70→70 |

Documentversie en vector zijn bij verzending en hosteindpunt gelijk, hoewel de
selectie verandert. Dezelfde documentgeneratie bewijst dus geen actuele selectie-
equivalentie. Selectieherstel ligt ná load28 en vóór Undo31; de daadwerkelijke
set_selection-call is nog niet apart geobserveerd. Geen gelijktijdigheid tussen
processen uit hun klokken afgeleid, geen algemene blijvende zichtbare fout of
host/worker-selectie-equivalentie bewezen. SelectionCursor-tak blijft open.

Echte Worker.postMessage doorsturend geobserveerd: oorspronkelijke this/bericht/
argumenten/transferlijst/retourpad, geen eigen aanvraag of framecommit.36bytes
vóór transfer exact aan workerrequest en hetzelfde managed updateargument;
oorspronkelijke buffer daarna detached. Geen pending vóór/na, geen pending-/reply-
bewijs voor dit directe pad. Geen selectieobject meegestuurd (genormaliseerd null).
Vier verse raw-scopes; lease vóór mutatie ingetrokken, oude tokens ongeldig,
lokale counters geen globale native generatie.9unieke native bron/vectorblokken
15089497bytes behouden/gehasht, bronketens exact aan volgende load/eindexport.
Fontlease actueel, tijdelijke descriptors/waarnemers hersteld.

Undo na observerstop herstelt oorspronkelijke tekst en gehele storySegments-
structuur. Daarna1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27grepen behouden.
RGB-documentuitsnede pixelgelijk aan U; eindbeeld handmatig bekeken. Statusbalk
2characters bij8bronposities blijft fout; geen volledige GUI-gelijkheid.
208modeltests opnieuw groen.31protocoltests,14broncontracten/8herhalingen,
volledige frontend-/Rust-suite/TypeScript/builds/platforms/edities/schema’s/
installers/release/CI niet herhaald. Geen snelheid-/duur-/IME-/glyph-/paint-/FPS-
of volledige65pagina-acceptatie. Alle132oude binaries, standaarddist529byte/mode/
mtime, SDK/productbron en vendorkern behouden; geen bouw onder4GiBvloer of
cache-/referentieopruiming.

```sh
python3 native/onderzoek/writer-selectietiming/controleren.py .local/integratiecontrole/native-selectietiming
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-selectietiming.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-selectietiming-opname.json.gz).
Opname apart/eenmaal opgeslagen; lokaal pad/bronnenarchief gebruiken relatieve link.
Eerdere referenties/opnamen ongemoeid. Lokale gehashte binary/worker blijven nodig;
geen zelfstandige bouwomgeving. Volgende stap: oorspronkelijke managed set_selection
na load28 en vóór Undo31 aan werkelijke aanvraag/argumenten/resultaat binden.
Geen productpromotie of issue/migratiegebied gesloten; ernstige Writer-lag/selectie-
teller, native fouten, overige contextassen/framecommit blijven open; certified:false.

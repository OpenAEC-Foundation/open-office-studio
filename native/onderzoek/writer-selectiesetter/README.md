# Werkelijke native setter voor selectieherstel

Eén eigen native Linux x86_64/schema2/2026.45.52-proef zonder journaalfeature
op bestaande U-kern/private binary/oorspronkelijke worker. Geen productwijziging,
nieuwe build of gewijzigde SDK-toelating. Expliciete oorspronkelijke setSelection
vormt bereik69→70; fysieke y vervangt één teken via invalidate/applyUpdate26/
apply_update_with_inference. Geen fysieke route voor maken van de selectie bewezen.

Managed set_selection afzonderlijk doorsturend geobserveerd, met oorspronkelijke
this/argumenten/retourpad.10calls vastgelegd; eerste3zonder bruikbare dispatch-id
niet als aanvraagbinding geaccepteerd. Alle10op dezelfde eigenaar/pointer,
oorspronkelijke methodebron exact in gehashte worker, normale undefined-retour
(genormaliseerd null met resultType), documentstate/vector vóór/na bytegelijk.
Managed getter leest selectie vóór/na. Alle tijdelijke descriptors exact hersteld.
Geen lineair-geheugencontrole vóór een Rustread of algemene setterdekking.

| Werkelijke sync | Native selectie vóór → na | Argumenten komen uit | Beperkte raw-lease vóór → na |
| --- | --- | --- | --- |
| Privé volledige sync25 | 70→70 → 69→70 | Eigen hostsnapshot én oorspronkelijke workersnapshot | geldig → geldig |
| Normale sync28 | 69→70 → 70→70 | Oorspronkelijke workersnapshot bij dispatch28 | ongeldig → ongeldig |
| Privé volledige sync30 | 70→70 → 70→70 | Eigen hostsnapshot én oorspronkelijke workersnapshot | nieuwe geldig → geldig |

Call28 is het gezochte herstel na load28 en vóór Undo31. Werkelijke request-id/type,
workersnapshotselectie en de vijf oorspronkelijke managed argumenten passen exact:
story, anchor-paraId/offset, head-paraId/offset. Oorspronkelijke SDK-route Un past
snapshotselectie na layout toe voor niet-authoritative snapshots; bron gecontroleerd.
Call28 behoort niet tot de privé layoutTrace25: die marker wordt niet als binding
voor de normale sync gebruikt. Dispatchcontext geeft wel werkelijk request28.
De raw-lease van de eerdere mutatie blijft ongeldig; selectieherstel vernieuwt hem
niet. Call30 bevestigt alleen de al herstelde caret. Eerste verifier zocht ten
onrechte de overgang bij30; eerdere verifierbron/afkeuring bewaard, oorspronkelijke
native opname ongewijzigd en niet opnieuw uitgevoerd.

Call25 toont dat een beperkte raw-APIlease kan blijven gelden terwijl selectie
verandert en documentstate/vector gelijk blijven. Raw-reset/layoutcounters bewegen
niet door deze setters en zijn geen globale native generatie of selectiecertificaat.
certified:false blijft gelden. Geen algemene actuele host/worker-selectie-equivalentie,
SelectionCursor-/mutatordekking of framecommit bewezen. Volgende stap: afzonderlijke
selectiegeneratie conservatief modelleren en setter-/mutatorinvalidatie testen.

Echte Worker.postMessage/workerrequest/zelfde managed updateargument36bytes exact;
oorspronkelijke transferlijst, buffer daarna detached. Geen pending-/replybewijs
voor directe invalidate, geen selectieobject meegestuurd (genormaliseerd null).
Hostgetter én encode/resolve tijdens verzending69→70, na operatie70→70; worker
vóór/na inference26 en losse load28 nog69→70, vervolgens setter28. Documentversie/
vector bij hostsend en hosteindpunt gelijk. Geen gelijktijdigheid tussen procesklokken
geclaimd. Vier verse raw-scopes, lease vóór mutatie ingetrokken/oude tokens ongeldig;
9unieke native bron/vectorblokken15089497bytes behouden/gehasht, bronketens exact aan
volgende load/eindexport; fontlease actueel.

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
python3 native/onderzoek/writer-selectiesetter/controleren.py .local/integratiecontrole/native-selectiesetter
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-selectiesetter.json)
en de [opname](../../../docs/tests/2026-12-04-writer-native-selectiesetter-opname.json.gz).
Opname apart/eenmaal opgeslagen; lokaal pad/bronnenarchief gebruiken relatieve link.
Eerdere referenties/opnamen ongemoeid. Lokale gehashte binary/worker blijven nodig;
geen zelfstandige bouwomgeving. Geen productpromotie of issue/migratiegebied gesloten;
ernstige Writer-lag/selectieteller, native fouten, overige contextassen/framecommit
blijven open; certified:false.

# Raw-lease bij fysieke Undo en Redo

Eén definitieve eigen native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-
proef op bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build of gewijzigde SDK-toelating.

De eerdere delete, expliciete volledige vernieuwing en fysieke y-invoer worden
opnieuw getoetst. Vóór Undo en vóór Redo volgt telkens een nieuwe volledige
load/layout in een verse observerscope. Vier scopes in totaal; oude leases
blijven ongeldig en zijn onbekend bij een volgende observer. Lokale tellers
0→1/1 zijn geen globale native generatie. Dezelfde managed eigenaar/pointer,
originele aanvragen/antwoorden en oorspronkelijke argumenten blijven behouden.

Fysieke Ctrl+Z verwijdert uitsluitend het eigen y-teken, Ctrl+Y herstelt het.
In deze ronde lopen **beide handelingen via applyUpdate**: request31 voor Undo,
request36 voor Redo, managed apply_update_with_inference. Lease vóór elke call
actueel, bij oorspronkelijke native uitvoering en na bronwijziging ongeldig.
Latere sync/load zonder bronverschil houdt het token ongeldig. Volle bronketen
na iedere actie bytegelijk aan de volgende volledige load; eindbron bytegelijk
aan de laatste mutatoruitvoer. Fontlease blijft actueel. Originele methodetekst,
this-identiteit/pointer, werkelijke request-id/type en producerpunten gecontroleerd.
Alle managed descriptors en tijdelijke waarnemers hersteld.

Dit bewijst de werkelijk uitgevoerde UI-Undo/Redo-routes naar applyUpdate, geen
directe worker-undo()/redo() of generieke geschiedenisdekking. Eén eigen teken,
geen brede merge-/historierace-, tabblad-/laad-/rebootstrap- of foutacceptatie.
De eigen caller voert geen aparte renderercommit uit. Native fouten, overige
contextassen/payload/framecommit blijven open; certified:false.

De eerste ronde is als bewijs afgekeurd: herhaalde volledige bronkopieën
overschreden de bestaande WebSocket-berichtgrens1009. Hosttekst na Undo/Redo was
gezien, maar de volledige workeropname kwam niet binnen. Grens niet verhoogd;
exacte eerdere bronnen/log/opname/beelden behouden. De definitieve export bewaart
elke byte-identieke bron/vector eenmaal in een SHA-pool. Alle8poolentries (samen
15089402bytes) zijn onafhankelijk gedecodeerd/gehasht; iedere verwijzing wordt op
lengte/SHA gecontroleerd. De volledige unieke bytes blijven in de gzip-opname.

Eigen y na observerafsluiting verwijderd en bronexact gecontroleerd. Daarna
1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,128XML-exacte tabellen,
styles/settings, proefkopie en27grepen behouden. RGB-documentuitsnede exact aan U;
eindbeeld handmatig bekeken. Statusbalk2tekens/0woorden bij8bronposities blijft
onjuist.208modeltests opnieuw groen.31protocoltests,14broncontracten/8herhalingen,
volledige frontend-/Rust-suite, TypeScript, builds/platforms/edities/schema’s/
installers/release/CI niet herhaald. Geen volledige GUI-/65pagina-/IME-/glyph-,
tussenfeedback-/paint-/FPS-, snelheid-/duuracceptatie.

De [opname](../../../docs/tests/2026-12-04-writer-native-raw-geschiedenis-opname.json.gz)
staat apart en eenmaal opgeslagen; lokaal proefpad/bronnenarchief gebruiken een
relatieve link binnen de repository. Manifest en opname hebben eigen SHA’s.
Geen oudere opname of referentie gewijzigd.

```sh
python3 native/onderzoek/writer-raw-geschiedenis/controleren.py .local/integratiecontrole/native-raw-geschiedenis
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-raw-geschiedenis.json).
Lokale gehashte binary/worker en eerdere bronreferenties blijven nodig; het
bewijs is geen zelfstandige bouwomgeving. Volgende stap: directe applyInput met
originele selectie-/updateoverdracht toetsen; brede geschiedenis/native fouten/
omgeving/framecommit en ernstige Writer-vertraging blijven open.

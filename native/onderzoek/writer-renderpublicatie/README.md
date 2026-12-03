# Diagnose van Writer-layoutpublicatie

Dit is afzonderlijke onderzoeksdiagnostiek, standaard uit. Geen productwijziging,
geen geaccepteerde invoeroplossing en geen wijziging aan versheidscontroles.
De private runtime gebruikt de f18c-lettertypekern uit de vorige proef en U als
SDK-basis. Alleen het editorasset krijgt twaalf diagnosepunten. De gewijzigde
vergelijkingen behouden strikte ongelijkheid, argumentvolgorde en resultaat.
De helper begrenst de rijopslag tot 10000 en bewaart objectidentiteit via WeakMap.

Twee eigen native Linux-processen met private fontkern tonen de afwijzingsgrens: 18/19 en
15/16 worker-layoutobjecten komen bij een achterhaalde layoutpass terug.
De sessie blijft gelijk, pending is daar false. Zij bereiken bronvergelijking
en layoutpublicatie niet. Alleen de eindlayout bereikt de latere cached-content-
en renderpass-/epochguards; die vergelijkingen zijn gelijk. Dit bewijst geen
fout in die latere guards en rechtvaardigt geen versoepeling daarvan.

De 86/76 fontantwoorden vallen exact uiteen in 61/54 achterhaalde passes,
6/6 actuele passes met veranderde bron en 19/16 toegelaten layouts.
Een derde proces met actieve269db-kern/oorspronkelijke worker gebruikt exact
dezelfde editor-diagnosebytes. Daar vallen75fontantwoorden uiteen in72vervangen
passes,2veranderde bronnen en1layout/frame. Er zijn daar geen verworpen
tussenlayouts: de uitval ligt al bij fontpreflight. De private fontversnelling
verplaatst de uitval dus dieper in de pipeline. Geen algemene hoofdoorzaak
of veilige guardversoepeling uit deze drie proeven afgeleid.

Alle syncs zijn op worker/id gekoppeld, met gelijke snapshot-/antwoordrevisies.
De daadwerkelijke layoutobjecten zijn naar de pipelinecallback gevolgd.

`instrumenteren.py` verwacht de bewaarde lokale private basis en schrijft een
nieuwe distkopie. `contract.cjs` toetst syntax, helpergedrag, rijgrens en exact
terugkeren naar U na omkeren van alle twaalf wijzigingen. `stroomcontrole.py`
controleert de volledige meetrijen en de disjuncte antwoordgroepen. Deze bestanden
zijn reviewbare bronkopieën; de meet- en bouwpaden blijven de paden van de lokale
proefmap. Het archief bevat ook de echte gewijzigde bundel, scripts en resultaten.
Bestaande kernbinaries, SDK, volledige bronrecepten en systeemgereedschap zijn
lokale gehashte afhankelijkheden; het archief is geen zelfstandige bouwomgeving.

Volgende stap: bind de toelatingsvoorwaarde van nieuwe host-layoutpasses aan
het werkelijk lopende workerverzoek en de bron-/sessie-/loadidentiteit. Onderzoek
die bestaande pending-route vóór een kandidaat. Behoud elke toegelaten update,
fontvolgorde, versheidscontrole en de mutatie-/UndoRedo-/load-/herstelgrenzen.
Geen willekeurige timer of onvoorwaardelijke publicatie van achterhaalde frames.

[Bewijs en controlegrenzen](../../../docs/tests/2026-12-03-writer-renderpublicatie.json).

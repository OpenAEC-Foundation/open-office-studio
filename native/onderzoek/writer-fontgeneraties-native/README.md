# Fontgeneratie op echte managed aanroepen

Eén definitieve native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-proef
gebruikt de bestaande private binary met oorspronkelijke worker en U-kern.
Geen product-/SDK-wijziging of nieuwe build.

De helper uit `font-generaties.mjs` wordt ongewijzigd in de worker geladen,
met gecontroleerde bron-SHA. Na startup begint de managed eigenaar onbekend.
Een expliciete eigen volledige hostfontverversing geeft revisie8→17; de
bestaande client verstuurt snapshot/extras via een echte sync, request/reply19.
De oorspronkelijke pendingentry blijft dezelfde; ok-antwoord en 3302679
framebytes worden normaal door de client gedecodeerd.

Twee exact opgeloste punten op oorspronkelijke workerbron vóór/na de echte
sync-layoutaanroep geven **het oorspronkelijke e-object** door aan de helper.
Alle negen oorspronkelijke managed clear-/registermethoden worden doorsturend
waargenomen: één clear, vier bytefonts en vier substituties. Iedere methode
gebruikt dezelfde managed this-eigenaar en pointer, hetzelfde workerrequest19,
een eigen geaccepteerd begin/eindticket en de oorspronkelijke terugkeerwaarde.
Functiebronnen komen exact uit de gehashte originele worker. Argumentbytes,
substitutieverwijzingen, volgorde en resultaten zijn binnen deze ronde gelijk
aan de hostlijst. Volgorde hoeft niet gelijk te zijn aan andere processen.

De helper is vóór de reeks onbekend, na alle negen aanroepen beperkt bekend
met een actuele lease, en na stop weer onbekend met een ongeldige oude lease.
Dit is een observergeneratie, geen uitgelezen Rust-fontcounter. Pointergelijkheid
alleen is geen eigendomsbewijs; deze proef controleert ook echte objectidentiteit.
Alle managed descriptors en tijdelijke syncwaarnemers zijn hersteld.

De eerste ronde was functioneel groen maar geen positief fontbindingsbewijs:
exact opgeloste punten gaven geen producercontext en alle managed tickets
weigerden. De helper bleef onbekend. Na Debugger.enable wordt in de definitieve
ronde opnieuw expliciet setBreakpointsActive(true) gezet en een eigen functie
drie keer geijkt. Daarna zijn daadwerkelijke begin/einde-context en alle
registraties verplicht. De oude bron, log, beelden en opname blijven behouden;
geen productfout afgeleid uit de ontbrekende meetdekking.

Functioneel:1110 fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128 XML-exacte tabellen, bytegelijke styles/settings, ongewijzigde proefkopie
en27eigen grepen behouden. RGB-documentuitsnede exact aan U; eindbeeld handmatig
bekeken. Statusbalk2tekens/0woorden bij8bronposities blijft onjuist. Geen gehele
GUI-, 65pagina-, IME-, glyph-, tussenfeedback-, paint/FPS-, snelheid- of langdurige
geheugenacceptatie. 208 modeltests en31protocoltests opnieuw groen.

De volledige eigen reeks is hier na startup geobserveerd. Native fout-,
gedeeltelijke registratie-, gemiste grens-, herstel-, delta-/rebootstrap-/load-
races en een **volgende echte fontquery/layoutpass met dit token** zijn nog niet
getoetst. Overige contextassen en payload/framecommit blijven open. Oude
raw-leasebewijzen van de eerste sync gelden niet automatisch na deze verversing.
`certified:false`; oorspronkelijke SDK-/producer-/paintguards ongewijzigd.
Geen Windows/macOS/ARM, andere edities/schema’s, installers/release/CI-claim.

```sh
python3 native/onderzoek/writer-fontgeneraties-native/controleren.py .local/integratiecontrole/native-fontgeneraties
```

Zie het [verslag](../../../docs/tests/2026-12-03-writer-native-fontgeneraties.json)
en bijbehorende bewijsarchief. De checker vereist de lokale gehashte binary/
worker en eerdere bronreferenties; het archief is geen zelfstandige bouwomgeving.
Ernstige Writer-invoer-/selectielag blijft open.

# Bronbinding van fontantwoord naar native layout

Onderzoek met bestaande U-binary, geen productwijziging of framevrijgave.
De private aanvraagvolger kan hetzelfde fonttoken met `startLayout` eenmaal
van font-klaar naar layout-wacht brengen. Dat controleert owner/bron en fase;
de methode bindt zelf geen willekeurige syncaanvraag of layoutbewijs.

De meetadapter houdt de echte uitgaande fontvraag en daaropvolgende echte
syncvraag kort vast, met oorspronkelijke pendingentries en berichten. Voor
het doorsturen van sync vergelijkt hij volledige eigen hostbronkopieën en
start dezelfde cyclus, zonder een nieuw token te maken. Inspectoropnamen
worden achteraf onafhankelijk gecontroleerd: de volledige bron en vector
sluiten byte-exact/hashgelijk aan van host/fontquery tot host/sync en de
werkelijke `layoutDocumentWithRegionsRetainedJson`-aanroep in de worker.
Dit is geen live in-band werkerbewijs of toegelaten layoutcertificaat.

Vier op de oorspronkelijke workerbron opgeloste autoContinue-punten volgen
fontquery en sync. Tijdelijke native doorstuurmethoden bewaren argumenten,
resultaten en descriptors. Een echte `loadState`-aanroep met 2320/2316 bytes
komt tussen fontquery en layout voor, terwijl de volle bron gelijk blijft.
Dit bewijst geen gelijkblijvende raw reset-/frame-/omgevingstoestand.
Die generaties moeten nog afzonderlijk worden gekoppeld. De zes overige
modelgeneraties blijven controledubbels, layout-/frameverifiers weigeren en
`certified` blijft false, ook bij het echte syncantwoord met frame.

Vijf nieuwe contracttests toetsen eenmaal starten, verkeerde owner/vroege
start, bronmutatie, oudere aanvraag en workerwissel. Samen met de bestaande
gevallen zijn 133 modeltests en 31 protocoltests groen. Twee definitieve
native ronden behouden 1110 fysieke ASCII-tekens, Undo/Redo, acht
selectieposities, 128 tabellen, styles/settings en 27 eigen tabelgrepen.
Beide documentuitsneden zijn RGB-exact aan de eerdere referentie.

Een eerste groene verkenning met behouden eigen x-marker is apart bewaard.
De definitieve ronden verwijderen alleen die eigen marker na de metingen
en het herstel, vóór de gewone invoer-/beeldvergelijking. De opnamen blijven
ongewijzigd. Geen volledige GUI-/65pagina-/IME-, snelheids- of platformclaim.

```sh
python3 native/onderzoek/writer-font-layout/controleren.py \
  .local/integratiecontrole/native-font-layout
```

[Bronkopieën, tokenfasen, echte layoutargumenten en grenzen](../../../docs/tests/2026-12-03-writer-native-font-layout.json).
Bestaande ELF/WASM, SDK en systeemgereedschap zijn gehashte lokale
afhankelijkheden; het bewijsarchief is geen zelfstandige bouwomgeving.

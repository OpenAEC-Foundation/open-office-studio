# Fontrevisie en native registratie uit elkaar houden

Dit is een broncontractproef voor de volgende contextbinding. Er is geen nieuwe
native proef of productwijziging. De gehashte oorspronkelijke workerbron hoort
bij de eerder getoetste private U-binary; de kern/binary is niet opnieuw gebouwd.

De hostmethoden `registerFont`, `registerSubstituteFont` en `clearFonts` verhogen
hun JavaScript-teller `I`. Clear zet ook ondergrens `A` op de nieuwe teller,
leegt de fontlijst en de meetcache. De workerfacade stuurt dezelfde API-namen
rechtstreeks naar de managed Wasm-methoden; die teksten verhogen `I` niet.
Dat zijn verschillende engines/lexicale contexten. De proef gebruikt bewust
eigen controledubbels, geen gedeelde host-/workerinstance in het product.

Een snapshot met bekende revisie tussen `A` en `I` stuurt een suffix van de
fontlijst. Bij bekende revisie gelijk aan `I` is de delta leeg. De bestaande
workerbasisguard weigert een basis die verschilt van `dn`. De registratieroute
zet `dn` tijdens verwerking op -1 en neemt pas daarna de snapshotrevisie over.
Dat is een protocolrevisie, geen uitgelezen Rust-fontgeneratie.

Daarom kan een nieuwe observer niet positief beginnen op alleen een gelijke
revisie of een lege delta. Een eerdere volledige set en alle tussenliggende
clear-/register-/substitutieresultaten moeten eerst bekend zijn. De eerdere
native verslagen bevatten wel fontsRevision/fontsBaseRevision, maar **niet de
volledige fonts-lijst**: afwezigheid van dat verslagveld bewijst geen lege set.
Er is hiermee geen fout in de bestaande productguard aangetoond.

`controleren.mjs` controleert de exacte worker-SHA en legt UTF-8-bronvensters
vast. De oorspronkelijke host-/workermethodeteksten, deltaselectie en basisguard
worden tegen eigen controledubbels uitgevoerd. Veertien gevallen toetsen bytekopie,
substitutievolgorde, clear/ondergrens, verschil tussen teller en raw-aanroep,
volledige/deltalijsten, ongeldige bekende revisies en afwijzing van verkeerde basis.
De volledige registratieroute wordt alleen als bron vastgelegd, niet uitgevoerd.

```sh
node native/onderzoek/writer-fontcontext/controleren.mjs
```

Optioneel accepteert de checker een pad naar exact dezelfde workerbron, ook uit
het eerdere [bewijsarchief](../../../docs/tests/2026-12-03-writer-native-viewport.tar.gz).
Dezelfde 14 gevallen zijn opnieuw groen uitgevoerd op de workerbron uit dat
SHA-gecontroleerde archief; een eigen kopie met één extra newline is geweigerd.
Andere bytes worden afgewezen. Zie het [broncontractverslag](../../../docs/tests/2026-12-03-writer-fontcontext-broncontracten.json).

Volgende stap: vóór de eerste volledige set observeren; oorspronkelijke fontbytes,
substitutieverwijzingen, clear-/registerresultaten en native eigenaar vastleggen.
Start onbekend bij ontbrekende voorgeschiedenis, gemiste grens of fout; herstel
vereist een volledig geobserveerde set. Dit daarna bij echte workerqueries en
layout controleren. Geen frame-/painttoelating versoepelen. Glyphomgeving, overige
contextassen, framepayload/commit en ernstige invoer-/selectielag blijven open.

# Fontquery naar volgende echte raw load/layout

Eén eigen native Linux x86_64/schema2/2026.45.52 zonder journaalfeature-proef,
bestaande private binary/oorspronkelijke worker/U-kern. Geen productwijziging,
nieuwe build of versoepelde SDK-toelating.

Na de gecontroleerde gemiste observermelding en volledige herstelreeks doet
request21 één echte managed fontquery met actuele fontlease uit set20.
Daarna volgt echte sync22 met actuele hostrevisie26/base26, lege fontdelta en
volledige bronstate. Dezelfde layoutInput komt uit de actuele hostsnapshot.
Originele pendingentry/reply behouden, ok-antwoord normaal door de client
gedecodeerd. De eigen caller voert geen aparte renderercommit uit.

Twee exacte producerpunten dragen het oorspronkelijke sync22-object over.
De oude raw-observer wordt expliciet gestopt: oude lease ongeldig, ook onbekend
bij de nieuwe observer. De ongewijzigde raw-helper wordt afzonderlijk op dezelfde
managed eigenaar aangesloten. Eén echte load geeft reset0→1; één echte
layout_document_with_regions_retained_json geeft layout0→1. De fontlease blijft
bij beide managed calls actueel. Originele functiebronnen matchen de worker;
werkelijk layoutargument na Ro/R vastgelegd, zonder algemene passthroughclaim.
Na load zijn volle bron-/vectorbytes onafhankelijk gelijk aan het eerdere
canonieke host-/workerpaar. Nieuwe API-layoutlease bij het producer-eindpunt
beperkt actueel; oude raw-lease blijft ongeldig. Descriptors hersteld.

**Negatief bereikbewijs:** na de latere eigen markerverwijdering verschilt de
native bronstaat van die opname na load22. Er is geen extra waargenomen publieke
load/layout-call; het APIlabel van de nieuwe helper blijft bij export actueel.
De afwijkende bronbytes en hashes worden verplicht onafhankelijk gecontroleerd.
Deze helper observeert dus niet alle mutators of interne layoutwijzigingen.
Dit is geen volledige native-generatie en mag geen blijvende layouttoelating
geven. Het is geen aangetoonde productguardfout: certified:false en alle positieve
layout-/frame-/payloadverifiers blijven uit. Stop maakt het APIlabel ongeldig.

Functioneel:1110fysieke ASCII-tekens, Undo/Redo, acht selectieposities,
128XML-exacte tabellen, styles/settings, proefkopie en27eigen grepen behouden.
RGB-documentuitsnede exact aan U; eindbeeld handmatig bekeken. Statusbalk2tekens/
0woorden bij8bronposities blijft onjuist.208modeltests opnieuw groen. Geen
native fout-/gedeeltelijke registratiedekking, startup/delta/rebootstrap/loadrace,
volledige bron-/omgevings-/glyph-/framecommitcertificering, GUI-/IME-/duur- of
snelheidsclaim.31protocoltests,14broncontracten/8herhalingen, volledige frontend-/
Rust-suite, TypeScript, builds/platforms/edities/schema’s/installers/release/CI
niet herhaald. Nieuwe opname rechtstreeks gecomprimeerd; oudere referenties intact.

```sh
python3 native/onderzoek/writer-font-raw-layout/controleren.py .local/integratiecontrole/native-font-raw-layout
```

Zie het [verslag](../../../docs/tests/2026-12-04-writer-native-font-raw-layout.json)
en bijbehorende archief. De checker vereist de lokale gehashte binary/worker en
eerdere bronreferenties; het archief is geen zelfstandige bouwomgeving.
Volgende stap: echte bronmutators aan intrekking van de raw-layoutlease koppelen,
met name het pad tussen sync22 en markerverwijdering vaststellen. Native fouten,
overige contextassen en payload/framecommit blijven open. Ernstige Writer-lag
en de selectieteller blijven open.
